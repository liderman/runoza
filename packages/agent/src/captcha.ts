import { languagePatterns } from "./locales/patterns.ts";
import { defaultLimits, type AgentLimits } from "@runoza/contracts";
import { turnPolicy, finishPayload, blockFinalTool } from "./turn-budget.ts";
import { handleRejectedCalls } from "./tool-feedback.ts";
import { readFile } from "node:fs/promises";
import { Agent, type AgentTool } from "@earendil-works/pi-agent-core";
import type { Model } from "@earendil-works/pi-ai";
import { secretBox } from "@runoza/auth";
import { type Database, sql } from "@runoza/db";
import { ExecutionError } from "@runoza/execution";
import {
  managedStream,
  MODEL_REQUEST_TIMEOUT_MS,
  type GenerationHooks,
} from "@runoza/providers";
import { resultText } from "./result-budget.ts";

type Usage = { input: number; output: number; totalTokens: number };

export const VERIFICATION_TOOL = "verification_process";
// Successful handoffs in one run before a tab that never clears stays blocked.
export const MAX_VERIFICATION_PASSES = 3;
export const VERIFICATION_PROMPT =
  "If the browser page requires human verification (including verification=manual), stop browser interactions and call verification_process with the goal, the observed check, and where it appeared. It runs the captcha skill in a separate helper on the configured verification model, and that helper only clears the check; it never performs your task. Use its result in your reply, and when it reports that the check is cleared continue the original task yourself with browser tools. Call it again if a new check appears.";
const MAX_CONTEXT_LENGTH = 4000;
export const verificationParameters = {
  type: "object",
  additionalProperties: false,
  required: ["context"],
  properties: {
    context: {
      type: "string",
      minLength: 1,
      maxLength: MAX_CONTEXT_LENGTH,
      description:
        "Describe what you wanted to accomplish, which CAPTCHA or human verification blocked you, and where it appeared. Include the relevant URL, page or window title, and other useful details as needed. Omit credentials, session tokens, and verification answers.",
    },
  },
} as const;

export function verificationContext(args: unknown): string {
  if (
    !args ||
    typeof args !== "object" ||
    Object.keys(args).length !== 1 ||
    !Object.hasOwn(args, "context") ||
    !("context" in args) ||
    typeof args.context !== "string" ||
    !args.context.trim() ||
    args.context.length > MAX_CONTEXT_LENGTH
  )
    throw new ExecutionError("VERIFICATION_CONTEXT_INVALID");
  return args.context;
}

// The helper clears one page, so it sees only the active tab and never the
// query or fragment where session tokens live. Other tabs stay out of scope.
import { decodeObservation } from "./tool-output.ts";
import { encode } from "@toon-format/toon";
function activeTabObservation(text: string, json: boolean) {
  try {
    const inventory = decodeObservation(text) as {
      activeTabId?: string | null;
      tabs?: { id: string; title: string; url: string }[];
    };
    const active = inventory.tabs?.find(
      (tab) => tab.id === inventory.activeTabId,
    );
    if (!active) return text;
    const cut = active.url.search(/[?#]/);
    return (json ? JSON.stringify : encode)({
      tab: {
        title: active.title,
        url: cut < 0 ? active.url : active.url.slice(0, cut),
      },
    });
  } catch {
    return text;
  }
}

function verificationObservations(
  tools: AgentTool[],
  _attachmentIds: Set<string>,
): AgentTool[] {
  return tools.map((tool) =>
    tool.name === "browser_tab_list"
      ? {
          ...tool,
          execute: async (...args: Parameters<AgentTool["execute"]>) => {
            const result = await tool.execute(...args);
            return {
              ...result,
              content: result.content.map((part) =>
                part.type === "text"
                  ? {
                      ...part,
                      text: activeTabObservation(
                        part.text,
                        (args[1] as { outputFormat?: string }).outputFormat ===
                          "json",
                      ),
                    }
                  : part,
              ),
            };
          },
        }
      : tool,
  );
}

export function readCaptchaSkill() {
  return readFile(
    new URL("./skills/captcha/SKILL.md", import.meta.url),
    "utf8",
  );
}

export async function captchaBypassEnabled(db: Database) {
  const { rows } = await sql<{ enabled: boolean }>`
    SELECT captcha_bypass_enabled AS enabled FROM browser_settings WHERE id=1`.execute(
    db,
  );
  return rows[0]?.enabled === true;
}

export function manualCheck(
  value: unknown,
): value is { verification: "manual" } {
  return (
    typeof value === "object" &&
    value !== null &&
    "verification" in value &&
    value.verification === "manual"
  );
}

// Bind a short confirmation to the immediately preceding handoff and
// the same desktop session. "Done" alone is never permission to browse.
export async function resumesCaptcha(
  db: Database,
  runId: string,
  request: string,
) {
  if (!languagePatterns.captchaCompleted.test(request.trim())) return false;
  const previous = await sql`SELECT 1 FROM chat_runs r
    JOIN messages u ON u.id=r.user_message_id
    JOIN chat_runs prev ON prev.assistant_message_id=u.parent_id AND prev.conversation_id=r.conversation_id
      AND prev.owner_id=r.owner_id AND prev.browser_device_id=r.browser_device_id AND prev.browser_grant_id=r.browser_grant_id
    JOIN code_actions a ON a.run_id=prev.id AND a.status='completed'
    WHERE r.id=${runId}::uuid AND prev.status='completed'
      AND (a.tool=${VERIFICATION_TOOL} OR (left(a.tool,8)='browser_'
        AND CASE WHEN a.output IS JSON OBJECT THEN a.output::jsonb->>'verification' END='manual')) LIMIT 1`.execute(
    db,
  );
  return !!previous.rows.length;
}

export async function runCaptchaSkill({
  limits = defaultLimits,
  remaining,
  db,
  org,
  override,
  context,
  tools,
  imageIds,
  key,
  signal,
  generation,
  account,
  loadSkill,
}: {
  db: Database;
  org: string;
  override: boolean | undefined;
  context: string;
  tools: AgentTool[];
  imageIds?: string[];
  key: string;
  signal: AbortSignal;
  generation: GenerationHooks;
  account: (usage: Usage | null) => void;
  loadSkill: () => Promise<string>;
  limits?: AgentLimits;
  remaining?: () => Promise<number | null>;
}) {
  const config = (
    await sql<{
      enabled: boolean;
      id: string | null;
      model: string | null;
      kind: string;
      base_url: string;
      secret_ciphertext: string;
    }>`
    SELECT s.captcha_bypass_enabled AS enabled,p.id,p.kind,p.base_url,p.secret_ciphertext,m.id AS model
    FROM browser_settings s
    LEFT JOIN browser_captcha_models b ON b.organization_id=${org}::uuid
    LEFT JOIN provider_connections p ON p.id=b.provider_id AND p.organization_id=b.organization_id AND p.enabled
    LEFT JOIN provider_models m ON m.provider_id=p.id AND m.id=b.model AND m.enabled
    WHERE s.id=1`.execute(db)
  ).rows[0];
  if (!(override ?? config?.enabled))
    throw new ExecutionError("VERIFICATION_DISABLED");
  if (!config?.id || !config.model || !key)
    throw new ExecutionError("VERIFICATION_MODEL_UNAVAILABLE");
  try {
    const skill = await loadSkill();
    if (!skill.trim()) throw new ExecutionError("VERIFICATION_SKILL_FAILED");
    const apiKey = secretBox(key).open(
      config.secret_ciphertext,
      "provider:" + config.id,
    );
    const model: Model<"openai-completions"> = {
      id: config.model,
      name: config.model,
      api: "openai-completions",
      provider:
        config.kind === "openrouter" ? "openrouter" : "runoza-compatible",
      baseUrl: config.base_url,
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 131072,
      maxTokens: 0,
      compat: { supportsStore: false, maxTokensField: "max_tokens" },
    };
    const attachmentIds = new Set(imageIds);
    const observations = verificationObservations(tools, attachmentIds);
    let turns = 0,
      policy = turnPolicy(0, limits.subagentSteps, null, limits, true);
    const agent = new Agent({
      prepareRequest: async () => {
        policy = turnPolicy(
          ++turns,
          limits.subagentSteps,
          (await remaining?.()) ?? null,
          limits,
          true,
        );
      },
      beforeToolCall: async () => blockFinalTool(policy),
      finishTurn: async () =>
        policy.final ? { action: "end" as const } : undefined,
      initialState: {
        model,
        systemPrompt: skill,
        tools: observations,
      },
      toolExecution: "sequential",
      streamFn: (selected, messages, request) =>
        managedStream(
          selected as Model<"openai-completions">,
          messages,
          {
            ...request,
            apiKey: apiKey || "local-no-key",
            timeoutMs: MODEL_REQUEST_TIMEOUT_MS,
            onPayload: (payload) => {
              const body = { ...(payload as Record<string, unknown>) };
              delete body.max_tokens;
              delete body.max_completion_tokens;
              finishPayload(body, messages.messages, policy);
              return body;
            },
          },
          {
            signal,
            recover: false,
            hooks: {
              ...generation,
              finish: async (id, attempt) => {
                await generation.finish(id, attempt);
                account(attempt.usage);
              },
            },
          },
        ),
    });
    handleRejectedCalls(agent);
    const abort = () => agent.abort();
    signal.addEventListener("abort", abort, { once: true });
    try {
      signal.throwIfAborted();
      await agent.prompt({
        role: "user",
        content:
          "Run the captcha skill with this context:\n\n" +
          context +
          (observations.some((tool) => tool.name === "analyze_image")
            ? "\n\nUser attachment image IDs: " +
              JSON.stringify([...attachmentIds])
            : ""),
        timestamp: Date.now(),
      });
      signal.throwIfAborted();
      const last = agent.state.messages.at(-1);
      if (last?.role === "assistant" && last.stopReason === "stop") {
        const result = last.content
          .flatMap((part) => (part.type === "text" ? [part.text] : []))
          .join("");
        if (result.trim()) return result;
      }
    } finally {
      signal.removeEventListener("abort", abort);
    }
  } catch {
    signal.throwIfAborted();
  }
  throw new ExecutionError("VERIFICATION_SKILL_FAILED");
}
