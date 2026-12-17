import { historyOutput } from "@runoza/agent";
import { recordMetrics } from "@runoza/telemetry";
import { sql, type Database } from "@runoza/db";
import { digest } from "@runoza/auth";
import {
  compactContext,
  microcompact,
  type SavedResult,
  compactionLimits,
  contextTokens,
  contextActionReferences,
  historyMessages,
  summaryWriter,
  ProviderError,
  type ContextMessage,
  type CompactionResult,
  type GenerationHooks,
} from "@runoza/providers";
import {
  isBrowserTool,
  isComputerTool,
  recordedActionHeader,
  windowHistoryHeader,
  type ChatMessage,
} from "@runoza/contracts";
type RecordedAction = {
  id: string;
  tool: string;
  input: string;
  output: string;
  status: string;
  output_chars: number;
  created_at?: string | Date;
  result_format?: "json" | "toon" | null;
  saved_notice?: boolean;
};
type RecordedActions = Map<
  string,
  { content: string; actions: RecordedAction[] }
>;
// Model view only. Keep the canonical messages intact for checkpoint hashes.
// Bound stale command logs per turn, retaining every ID, error and recent result.
export function workingActions(actions: RecordedAction[]) {
  const repository = new Set([
    "execute",
    "read_file",
    "workspace_search",
    "workspace_list",
    "write_file",
    "edit_file",
  ]);
  if (
    actions.reduce(
      (n, a) =>
        n + (repository.has(a.tool) ? a.input.length + a.output.length : 0),
      0,
    ) <= 48000
  )
    return actions;
  let remaining = 12000;
  return actions
    .slice()
    .reverse()
    .map((a, i) => {
      if (a.status !== "completed" || !repository.has(a.tool)) return a;
      const cost = a.output.length + a.input.length;
      if (i < 4 && remaining >= cost) {
        remaining -= cost;
        return a;
      }
      const input =
        a.input.length > 160 ? a.input.slice(0, 156) + " …" : a.input;
      const output =
        a.output.length > 140
          ? "Saved result. Use history_read with this id for details."
          : a.output;
      return { ...a, input, output };
    })
    .reverse();
}

function actionTranscript(actions: RecordedAction[]) {
  // Desktop references are single-use. Historical action IDs in assistant
  // prose can otherwise be mistaken for live window IDs on a follow-up.
  if (
    actions.some((a) => isComputerTool(a.tool)) &&
    actions.every(
      (a) =>
        isComputerTool(a.tool) ||
        (a.tool === "skills_read" &&
          a.input.includes("builtin:runoza-computer")),
    )
  ) {
    return (
      "\n" +
      windowHistoryHeader +
      actions.map((a) => a.tool + " (" + a.status + ")").join(", ") +
      "]"
    );
  }
  return actions.length
    ? "\n" +
        recordedActionHeader +
        "\n" +
        actions
          .map(
            (a) =>
              "[Action " +
              a.id +
              " · " +
              a.tool +
              " · " +
              a.status +
              "]\n" +
              a.input +
              "\n" +
              historyOutput(
                a.saved_notice ? "spill" : a.tool,
                a.output,
                a.result_format ?? "toon",
              ),
          )
          .join("\n")
    : "";
}
function historicalBrowserAction(action: RecordedAction): RecordedAction {
  const page: Record<string, string | number> = {};
  if (
    [
      "browser_snapshot",
      "browser_wait",
      "browser_navigate",
      "browser_history",
    ].includes(action.tool)
  ) {
    try {
      const result = JSON.parse(action.output);
      if (typeof result.url === "string") page.url = result.url;
      if (typeof result.title === "string") page.title = result.title;
      if (typeof result.httpStatus === "number")
        page.httpStatus = result.httpStatus;
    } catch {}
  }
  const error = action.output.match(/^BROWSER_[A-Z_]+/)?.[0];
  return {
    ...action,
    input: "",
    output: JSON.stringify({
      ...page,
      ...(error ? { error } : {}),
      note: "Earlier run. Read the current page before claiming fresh results or using a control.",
    }),
  };
}

export async function addActionHistory(db: Database, history: ChatMessage[]) {
  const recorded: RecordedActions = new Map();
  if (!history.length) return recorded;
  const rows = (
    await sql<
      RecordedAction & { assistant_message_id: string }
    >`SELECT r.assistant_message_id,a.created_at,a.id,a.tool,a.result_format,(a.context_output IS NOT NULL AND a.tool NOT IN ('run_skill','run_subagent')) AS saved_notice,CASE WHEN length(a.input)>2000 THEN left(a.input,2000) || E'\n[Remaining tool arguments omitted from working context.]' ELSE a.input END AS input,CASE WHEN a.context_output IS NOT NULL THEN a.context_output WHEN length(a.output)>30000 THEN left(a.output,12000) || E'\n[Middle omitted from working context; use history_read with this action ID for the saved result.]\n' || right(a.output,12000) ELSE a.output END AS output,a.status,length(a.output)::integer AS output_chars FROM code_actions a JOIN chat_runs r ON r.id=a.run_id WHERE a.agent_name IS NULL AND r.assistant_message_id IN (${sql.join(history.map((m) => sql`${m.id}::uuid`))}) ORDER BY a.created_at,a.id`.execute(
      db,
    )
  ).rows;
  for (const message of history) {
    const actions = rows
      .filter((a) => a.assistant_message_id === message.id)
      .map(({ assistant_message_id: _, ...a }) =>
        isComputerTool(a.tool)
          ? {
              ...a,
              input: "",
              output:
                "Earlier Mac window action. Its state and references expired. Read a fresh computer_snapshot if the user still shares the window.",
            }
          : isBrowserTool(a.tool)
            ? historicalBrowserAction(a)
            : a.tool === "skills_read" &&
                a.input.includes("builtin:runoza-computer")
              ? {
                  ...a,
                  output:
                    "Computer Use instructions from a prior run. Check current sharing and permissions.",
                }
              : a.tool === "skills_read" &&
                  a.input.includes("builtin:runoza-browser")
                ? {
                    ...a,
                    output:
                      "Browser skill read in an earlier run. Load the current instructions before relying on them for a new browser task.",
                  }
                : a,
      );
    recorded.set(message.id, { content: message.content, actions });
    message.content += actionTranscript(actions);
  }
  return recorded;
}
export function contextSourceHash(
  history: ChatMessage[],
  instructions: string,
) {
  return digest(
    JSON.stringify([
      instructions,
      history.map((m) => [m.id, m.parent_id, m.role, m.content]),
    ]),
  );
}
// Reconstruct only complete, recorded workspace exchanges. Never derive calls
// from assistant prose, or carry expired browser/window references as calls.
export function priorWorkspaceTurns(
  actions: RecordedAction[],
  model: string,
): ContextMessage[] | undefined {
  const turns: ContextMessage[] = [];
  for (const a of actions) {
    if (
      !["completed", "failed"].includes(a.status) ||
      a.input.endsWith(" …") ||
      a.input.includes("[Remaining tool arguments omitted")
    )
      return;
    let args: Extract<
      Extract<ContextMessage, { role: "assistant" }>["content"][number],
      { type: "toolCall" }
    >["arguments"];
    if (a.tool === "execute") args = { command: a.input };
    else if (a.tool === "read_file") args = { path: a.input };
    else if (
      [
        "write_file",
        "edit_file",
        "workspace_search",
        "workspace_list",
      ].includes(a.tool)
    ) {
      try {
        args = JSON.parse(a.input);
      } catch {
        return;
      }
      if (!args || typeof args !== "object" || Array.isArray(args)) return;
    } else return;
    if (a.result_format === "json") args.outputFormat = "json";
    const call = historyMessages(
      [{ role: "assistant", content: "", created_at: a.created_at }],
      model,
    )[0];
    if (call?.role !== "assistant") return;
    const id = "hist_" + a.id.replaceAll("-", "");
    turns.push(
      {
        ...call,
        content: [{ type: "toolCall", id, name: a.tool, arguments: args }],
        stopReason: "toolUse",
      },
      {
        role: "toolResult",
        toolCallId: id,
        toolName: a.tool,
        isError: a.status === "failed",
        timestamp: call.timestamp,
        details: { actionId: a.id },
        content: [
          {
            type: "text",
            text: historyOutput(
              a.saved_notice ? "spill" : a.tool,
              a.output,
              a.result_format ?? "toon",
            ),
          },
        ],
      },
    );
  }
  return turns;
}
function conversationMessages(
  history: ChatMessage[],
  model: string,
  branch = history,
  recorded?: RecordedActions,
) {
  const commands = new Set(
    branch
      .filter(
        (m) =>
          m.role === "user" && /^\/compaction(?:\s|$)/.test(m.content.trim()),
      )
      .map((m) => m.id),
  );
  return history.flatMap<ContextMessage>((m) => {
    if (
      commands.has(m.id) ||
      (m.role === "assistant" && m.parent_id && commands.has(m.parent_id))
    )
      return [];
    const original = m.role === "assistant" ? recorded?.get(m.id) : undefined;
    if (!original?.actions.length) return historyMessages([m], model);
    const turns = priorWorkspaceTurns(original.actions, model);
    if (!turns) return historyMessages([m], model);
    if (original.content)
      turns.push(
        ...historyMessages(
          [
            {
              role: "assistant",
              content: original.content,
              created_at: m.created_at,
            },
          ],
          model,
        ),
      );
    return turns;
  });
}
// A checkpoint can contain raw tool batches from the previous Mac session.
// Omit expired calls and their results together, preserving mixed batches,
// assistant prose and the immutable journal for the original run.
function previousSession(messages: ContextMessage[]) {
  return messages.flatMap<ContextMessage>((message) => {
    if (message.role === "toolResult" && isComputerTool(message.toolName))
      return [];
    if (message.role !== "assistant") return [message];
    const content = message.content.filter(
      (p) => p.type !== "toolCall" || !isComputerTool(p.name),
    );
    if (content.length === message.content.length) return [message];
    if (!content.length) return [];
    return [
      {
        ...message,
        content,
        stopReason: content.some((p) => p.type === "toolCall")
          ? message.stopReason
          : "stop",
      },
    ];
  });
}
export async function restoreContext(
  db: Database,
  conversation: string,
  owner: string,
  history: ChatMessage[],
  instructions: string,
  model: string,
  recorded?: RecordedActions,
  slim = false,
  nativeHistory = false,
) {
  const rows = (
    await sql<{
      anchor_message_id: string;
      source_hash: string;
      model_messages: ContextMessage[];
    }>`SELECT anchor_message_id,source_hash,model_messages FROM chat_compactions WHERE conversation_id=${conversation}::uuid AND owner_id=${owner}::uuid ORDER BY created_at DESC,id DESC LIMIT 100`.execute(
      db,
    )
  ).rows;
  const projected: RecordedActions = new Map();
  for (const row of rows) {
    const index = history.findIndex((m) => m.id === row.anchor_message_id);
    if (
      index < 0 ||
      contextSourceHash(history.slice(0, index + 1), instructions) !==
        row.source_hash
    )
      continue;
    const covered = contextActionReferences(row.model_messages);
    const remaining = history.slice(index + 1).map((message) => {
      const original = recorded?.get(message.id);
      if (!original) return message;
      // Completed action results are immutable evidence. Only omit exact IDs
      // already carried by the checkpoint, never pending/unknown outcomes or
      // assistant prose. Keep the canonical history unchanged for hash checks.
      const actions = original.actions.filter(
        (a) => a.status !== "completed" || covered.get(a.id) !== a.tool,
      );
      const selected = slim ? workingActions(actions) : actions;
      if (nativeHistory)
        projected.set(message.id, {
          content: original.content,
          actions: selected,
        });
      return {
        ...message,
        content: original.content + actionTranscript(selected),
      };
    });
    return [
      ...previousSession(row.model_messages),
      ...conversationMessages(remaining, model, history, projected),
    ];
  }
  if (slim && recorded)
    return conversationMessages(
      history.map((message) => {
        const original = recorded.get(message.id);
        if (nativeHistory && original)
          projected.set(message.id, {
            content: original.content,
            actions: workingActions(original.actions),
          });
        return original
          ? {
              ...message,
              content:
                original.content +
                actionTranscript(workingActions(original.actions)),
            }
          : message;
      }),
      model,
      history,
      projected,
    );
  return conversationMessages(
    history,
    model,
    history,
    nativeHistory ? recorded : undefined,
  );
}
export function contextManager(options: {
  db: Database;
  runId: string;
  lease: string;
  owner: string;
  conversation: string;
  anchor: string;
  sourceHash: string;
  microcompaction?: boolean;
  loopGuard?: boolean;
  model: string;
  contextLimit: number;
  reasoning: Record<string, unknown>;
  connection: { base_url: string; kind: string; key: string };
  signal: AbortSignal;
  notify: (type: string) => Promise<unknown>;
  authorize: () => Promise<void>;
  generation?: GenerationHooks;
}) {
  const { db, runId, lease, signal } = options;
  const limits = compactionLimits(
    options.contextLimit,
    Number(options.reasoning.max_tokens) || undefined,
  );
  const microTrigger = Math.ceil(limits.contextTokens / 2);
  const projectSaved = async (messages: ContextMessage[]) => {
    const ids = new Map<string, string>();
    for (const message of messages) {
      if (message.role !== "toolResult") continue;
      const details = message.details as { actionId?: unknown } | undefined;
      if (
        typeof details?.actionId === "string" &&
        /^[a-f0-9-]{36}$/i.test(details.actionId)
      )
        ids.set(message.toolCallId, details.actionId);
    }
    const saved = new Map<string, SavedResult>();
    if (ids.size) {
      const rows = (
        await sql<{
          id: string;
          tool: string;
          status: string;
          chars: number;
        }>`SELECT a.id,a.tool,a.status,length(a.output)::integer AS chars FROM code_actions a JOIN chat_runs r ON r.id=a.run_id WHERE a.id IN (${sql.join([...new Set(ids.values())].map((id) => sql`${id}::uuid`))}) AND r.conversation_id=${options.conversation}::uuid AND r.owner_id=${options.owner}::uuid`.execute(
          db,
        )
      ).rows;
      for (const [call, id] of ids) {
        const row = rows.find((r) => r.id === id);
        if (row)
          saved.set(call, {
            actionId: row.id,
            tool: row.tool,
            status: row.status,
            chars: row.chars,
          });
      }
    }
    return microcompact({
      messages,
      model: options.model,
      trigger: microTrigger,
      saved,
    });
  };
  const writer = summaryWriter(
    options.connection,
    options.model,
    options.contextLimit,
    options.reasoning,
    options.generation,
  );
  let lastFailedSize: number | undefined;
  let count = 0;
  let guard: { turn: number; last?: number; rapid: number } | undefined;
  return async (
    messages: ContextMessage[],
    manual = false,
    focus = "",
    onlyPending = false,
    child = false,
  ) => {
    await options.authorize();
    signal.throwIfAborted();
    // A child's private context must never consume the main agent's manual
    // request, guard counters, or install a checkpoint in the conversation.
    if (child) {
      if (
        options.microcompaction &&
        contextTokens(options.model, messages) >= microTrigger
      )
        messages = (await projectSaved(messages)).messages;
      const compacted = await compactContext({
        messages,
        model: options.model,
        contextLimit: options.contextLimit,
        outputTokens: limits.outputTokens,
        signal,
        write: writer,
      });
      return compacted?.messages ?? messages;
    }
    const requests = (
      await sql<{
        id: string;
        focus: string;
      }>`SELECT id,focus FROM compaction_requests WHERE run_id=${runId}::uuid AND status='pending' ORDER BY created_at,id`.execute(
        db,
      )
    ).rows;
    if (onlyPending && !requests.length) return messages;
    const forced = manual || requests.length > 0;
    if (!guard) {
      const row = (
        await sql<{
          loop_guard: { compaction?: typeof guard };
        }>`SELECT loop_guard FROM chat_runs WHERE id=${runId}::uuid`.execute(db)
      ).rows[0];
      guard = row?.loop_guard?.compaction ?? { turn: 0, rapid: 0 };
    }
    guard.turn++;
    if (options.loopGuard)
      await sql`UPDATE chat_runs SET loop_guard=loop_guard || ${JSON.stringify({ compaction: guard })}::jsonb WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running'`.execute(
        db,
      );
    let size = contextTokens(options.model, messages);
    if (!forced && options.microcompaction && size >= microTrigger) {
      const micro = await projectSaved(messages);
      if (micro.cleared) {
        await options.authorize();
        signal.throwIfAborted();
        await db.transaction().execute(async (trx) => {
          const active = (
            await sql`SELECT id FROM chat_runs WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running' FOR UPDATE`.execute(
              trx,
            )
          ).rows.length;
          if (!active) throw new ProviderError("RUN_CANCELLED");
          await sql`INSERT INTO chat_compactions(conversation_id,owner_id,run_id,anchor_message_id,source_hash,summary,model_messages,model,before_tokens,after_tokens,usage) VALUES (${options.conversation}::uuid,${options.owner}::uuid,${runId}::uuid,${options.anchor}::uuid,${options.sourceHash},'Saved result projection; original action evidence retained.',${JSON.stringify(micro.messages.filter((m) => m.role !== "system"))}::jsonb,${options.model},${micro.before},${micro.after},${JSON.stringify({ kind: "microcompaction", cleared: micro.cleared, input: 0, output: 0, totalTokens: 0 })}::jsonb)`.execute(
            trx,
          );
          await sql`UPDATE chat_runs SET microcompaction_count=microcompaction_count+1,context_estimate=${JSON.stringify({ tokens: micro.after, inputBudget: limits.inputBudget, contextTokens: limits.contextTokens, outputTokens: limits.outputTokens, safetyTokens: limits.safetyTokens, method: "estimated" })}::jsonb WHERE id=${runId}::uuid`.execute(
            trx,
          );
        });
        recordMetrics({
          "runoza.microcompaction_cleared": micro.cleared,
          "runoza.microcompaction_saved_tokens": micro.before - micro.after,
        });
        messages = micro.messages;
        size = micro.after;
        await options.notify("context.microcompaction.completed");
      }
    }
    await sql`UPDATE chat_runs SET context_estimate=${JSON.stringify({ tokens: size, inputBudget: limits.inputBudget, contextTokens: limits.contextTokens, outputTokens: limits.outputTokens, safetyTokens: limits.safetyTokens, method: "estimated" })}::jsonb WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running'`.execute(
      db,
    );
    if (
      !forced &&
      (size < limits.trigger ||
        (lastFailedSize !== undefined &&
          size <
            lastFailedSize +
              Math.max(1024, Math.floor(limits.contextTokens * 0.05)) &&
          size <= limits.inputBudget))
    )
      return messages;
    await sql`UPDATE chat_runs SET compaction_state='running' WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running'`.execute(
      db,
    );
    await options.notify("context.compaction.started");
    let result: CompactionResult | null;
    try {
      if (options.loopGuard && !forced) {
        guard.rapid =
          guard.last !== undefined && guard.turn - guard.last <= 2
            ? guard.rapid + 1
            : 0;
        guard.last = guard.turn;
        await sql`UPDATE chat_runs SET loop_guard=loop_guard || ${JSON.stringify({ compaction: guard })}::jsonb WHERE id=${runId}::uuid AND lease=${lease}::uuid`.execute(
          db,
        );
        if (guard.rapid >= 2) throw new ProviderError("AGENT_CONTEXT_LOOP");
      }
      if (++count > 32) throw new ProviderError("COMPACTION_TOO_LARGE");
      result = await compactContext({
        messages,
        model: options.model,
        contextLimit: options.contextLimit,
        outputTokens: limits.outputTokens,
        force: forced,
        focus: requests.at(-1)?.focus || focus,
        signal,
        write: writer,
      });
      if (result && !forced && options.loopGuard && guard.rapid === 1)
        result.messages.push({
          role: "system",
          content:
            "Context budget warning: repeated compaction has been necessary within two model turns. Use smaller output pages and inspect specific evidence. Another rapid refill stops this run; do not repeat completed actions.",
          timestamp: Date.now(),
        });
      signal.throwIfAborted();
      await options.authorize();
      await db.transaction().execute(async (trx) => {
        const active = (
          await sql`SELECT id FROM chat_runs WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running' FOR UPDATE`.execute(
            trx,
          )
        ).rows.length;
        if (!active) throw new ProviderError("RUN_CANCELLED");
        if (result)
          await sql`INSERT INTO chat_compactions(conversation_id,owner_id,run_id,anchor_message_id,source_hash,summary,model_messages,model,before_tokens,after_tokens,usage) VALUES (${options.conversation}::uuid,${options.owner}::uuid,${runId}::uuid,${options.anchor}::uuid,${options.sourceHash},${result.summary},${JSON.stringify(result.messages.filter((m) => m.role !== "system"))}::jsonb,${options.model},${result.beforeTokens},${result.afterTokens},${JSON.stringify(result.usage)}::jsonb)`.execute(
            trx,
          );
        if (requests.length)
          await sql`UPDATE compaction_requests SET status='completed' WHERE id IN (${sql.join(requests.map((r) => sql`${r.id}::uuid`))})`.execute(
            trx,
          );
        await sql`UPDATE chat_runs SET context_estimate=${JSON.stringify({ tokens: result ? contextTokens(options.model, result.messages) : size, inputBudget: limits.inputBudget, contextTokens: limits.contextTokens, outputTokens: limits.outputTokens, safetyTokens: limits.safetyTokens, method: "estimated" })}::jsonb,compaction_state=${result ? "completed" : "unchanged"},compaction_count=compaction_count+${result ? 1 : 0} WHERE id=${runId}::uuid`.execute(
          trx,
        );
      });
      await options.notify(
        result
          ? "context.compaction.completed"
          : "context.compaction.unchanged",
      );
      lastFailedSize = result ? undefined : size;
      return result?.messages ?? messages;
    } catch (error) {
      if (requests.length)
        await sql`UPDATE compaction_requests SET status='failed' WHERE id IN (${sql.join(requests.map((r) => sql`${r.id}::uuid`))})`.execute(
          db,
        );
      await sql`UPDATE chat_runs SET compaction_state='failed' WHERE id=${runId}::uuid AND lease=${lease}::uuid AND status='running'`.execute(
        db,
      );
      await options.notify("context.compaction.failed");
      if (
        signal.aborted ||
        forced ||
        size > limits.inputBudget ||
        (error instanceof ProviderError &&
          [
            "AGENT_CONTEXT_LOOP",
            "AGENT_STEP_LIMIT",
            "AGENT_TIMEOUT",
            "RUN_CANCELLED",
          ].includes(error.code))
      )
        throw error;
      // A failed proactive summary must not destroy usable context or retry
      // forever on an unchanged transcript. The hard request guard stays active.
      lastFailedSize = size;
      return messages;
    }
  };
}
