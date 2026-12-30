import type { Language } from "@runoza/ui/language";
import { translate, localize } from "@runoza/ui/language";
import { markdownOptions } from "./markdown.ts";
import { AgentActivity, AgentRoster, isAgent } from "./AgentActivity.tsx";
import { skippedCheck } from "@runoza/contracts";
import { Disclosure, Icon, Text } from "@gravity-ui/uikit";
import {
  RunActivity as Activity,
  type RunActivityState,
} from "@gravity-ui/aikit/experimental";
import { Gear } from "@gravity-ui/icons";
import { useRunActivity } from "./useRunActivity.ts";
import { RunErrorNotice } from "./RunActivity.tsx";
import { ReadBatchActivity } from "./ReadBatchActivity.tsx";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useRef,
  useLayoutEffect,
  useEffect,
  memo,
  type ReactNode,
} from "react";
import type { IdentityClient } from "@runoza/api-client";
import type { ChatMessage, ChatRun, CodeAction } from "@runoza/contracts";
import {
  ToolMessage,
  ThinkingMessageGroup,
  MarkdownRenderer,
} from "@gravity-ui/aikit";
import type {
  TMessageContent,
  TAssistantMessageContent,
  MessageRendererRegistry,
} from "@gravity-ui/aikit";
import {
  CodeActivity,
  codeActionLabel,
  codeActionTitle,
  unconfirmedInput,
  actionKind,
  actionIcon,
} from "./CodeActivity.tsx";
import {
  actionAnchor,
  actionInput,
  actionOutput,
  revealRunEvent,
  runAnchor,
  runPresentation,
  runDuration,
} from "./run-presentation.ts";
import { ActionVerification } from "./ActionVerification.tsx";
type SingleActionPart = TMessageContent<
  "runoza-tool",
  { runId?: string; actionId: string; snapshot?: CodeAction }
>;
type WorkPart =
  | SingleActionPart
  | TMessageContent<"text", { text: string }>
  | TMessageContent<
      "thinking",
      {
        content: string;
        title: string;
        status: "thinking" | "thought";
        defaultExpanded: boolean;
      }
    >;
type ActionGroupPart = TMessageContent<
  "runoza-tools",
  { runId?: string; parts: WorkPart[] }
>;
export type ActionPart =
  | SingleActionPart
  | ActionGroupPart
  | import("./AnswerFiles.tsx").AnswerPart;
const Context = createContext<{
  api: IdentityClient;
  runs: ReadonlyMap<string, ChatRun>;
  locale: Language;
  targetLabel?: string;
  onDismissError?: (runId: string) => void;
} | null>(null);
export function TranscriptProvider({
  children,
  api,
  runs,
  locale,
  targetLabel,
  onDismissError,
}: {
  children: ReactNode;
  api: IdentityClient;
  runs: ChatRun[];
  locale: Language;
  targetLabel?: string;
  onDismissError?: (runId: string) => void;
}) {
  const indexed = useMemo(
    () => new Map(runs.map((run) => [run.id, run])),
    [runs],
  );
  const value = useMemo(
    () => ({ api, runs: indexed, locale, targetLabel, onDismissError }),
    [api, indexed, locale, targetLabel, onDismissError],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
function ToolPart({ part }: { part: TMessageContent }) {
  const context = useContext(Context);
  const data = part.data as SingleActionPart["data"];
  const run = data.runId ? context?.runs.get(data.runId) : undefined;
  return (
    <ToolPartBody
      data={data}
      run={run}
      api={context?.api}
      locale={context?.locale ?? "en"}
      targetLabel={context?.targetLabel}
    />
  );
}
const ToolPartBody = memo(function ToolPartBody({
  data,
  run,
  api,
  locale,
  targetLabel,
}: {
  data: SingleActionPart["data"];
  run?: ChatRun;
  api?: IdentityClient;
  locale: Language;
  targetLabel?: string;
}) {
  if (data.snapshot)
    return (
      <div
        id={actionAnchor(data.snapshot.id)}
        tabIndex={-1}
        className="run-action-anchor"
      >
        <ToolMessage
          view="compact"
          toolName={codeActionTitle(data.snapshot, locale)}
          toolIcon={<Icon data={actionIcon(data.snapshot.tool)} size={14} />}
          secondaryText={
            unconfirmedInput(data.snapshot) || skippedCheck(data.snapshot)
              ? undefined
              : codeActionLabel(data.snapshot.status, locale)
          }
          status={
            unconfirmedInput(data.snapshot) || skippedCheck(data.snapshot)
              ? "cancelled"
              : data.snapshot.status === "completed"
                ? "success"
                : ["failed", "unknown"].includes(data.snapshot.status)
                  ? "error"
                  : "cancelled"
          }
          bodyContent={
            <div className="stack">
              {isAgent(data.snapshot.tool) ? (
                <AgentActivity action={data.snapshot} locale={locale} />
              ) : (
                <pre className="code-output">{actionInput(data.snapshot)}</pre>
              )}
              {data.snapshot.tool === "read_batch" && (
                <ReadBatchActivity
                  output={data.snapshot.output}
                  status={data.snapshot.status}
                  locale={locale}
                  label={(name) => codeActionLabel(name, locale)}
                />
              )}
              {data.snapshot.output &&
                !isAgent(data.snapshot.tool) &&
                data.snapshot.tool !== "read_batch" && (
                  <pre className="code-output">
                    {actionOutput(data.snapshot, locale)}
                  </pre>
                )}
            </div>
          }
        />
        <ActionVerification action={data.snapshot} locale={locale} />
      </div>
    );
  return api && run ? (
    <CodeActivity
      api={api}
      run={run}
      locale={locale}
      actionId={data.actionId}
      targetLabel={targetLabel}
    />
  ) : null;
});
function ToolGroup({ part }: { part: TMessageContent }) {
  const context = useContext(Context);
  const data = part.data as ActionGroupPart["data"];
  const run = data.runId ? context?.runs.get(data.runId) : undefined;
  return context && run ? (
    <LiveToolGroup context={context} data={data} run={run} />
  ) : context ? (
    <Activity
      id={part.id ?? "work"}
      durationMs={0}
      state="completed"
      label={
        context.locale === "ru"
          ? "Ход работы"
          : translate(context.locale, "Work done")
      }
      steps={[
        {
          id: "work",
          kind: "commentary",
          content: (
            <WorkDetails
              parts={data.parts}
              locale={context.locale}
              actions={new Map()}
            />
          ),
        },
      ]}
      renderStep={(step) => (step.kind === "commentary" ? step.content : null)}
    />
  ) : null;
}

function LiveToolGroup({
  context,
  data,
  run,
}: {
  context: NonNullable<React.ContextType<typeof Context>>;
  data: ActionGroupPart["data"];
  run: ChatRun;
}) {
  const { api, locale } = context;
  const ru = locale === "ru";
  const hasTool = data.parts.some((p) => p.type === "runoza-tool");
  const hasAttempts = (run.generation_calls ?? 0) > 0;
  const activity = useRunActivity(
    api,
    run,
    hasTool ||
      (run.mode === "code" && ["running", "queued"].includes(run.status)),
  );
  const model = runPresentation(run, locale, activity.data);
  const actions = new Map(
    activity.data?.actions.map((action) => [action.id, action]),
  );
  const pending = new Set(
    activity.data?.actions
      .filter((action) => model.active && action.status === "pending")
      .map((action) => action.id),
  );
  for (const question of activity.data?.questions ?? []) {
    if (model.active) pending.add(question.actionId);
  }
  const needsInput =
    pending.size > 0 ||
    model.state === "waiting_approval" ||
    model.state === "reviewing";
  const state: RunActivityState = model.active
    ? needsInput
      ? "needs-input"
      : "running"
    : run.status === "cancelled"
      ? "cancelled"
      : run.status === "failed" || run.error_code || model.uncertainAction
        ? "error"
        : "completed";
  const autoExpanded = model.active;
  const [disclosure, setDisclosure] = useState<{
    active: boolean;
    expanded: boolean;
    actionId?: string;
  }>();
  const root = useRef<HTMLDivElement>(null);
  const attentionFocus = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (
      attentionFocus.current &&
      !attentionFocus.current.isConnected &&
      document.activeElement === document.body
    ) {
      root.current?.focus({ preventScroll: true });
      attentionFocus.current = null;
    }
  });
  const expanded =
    disclosure?.active === autoExpanded ? disclosure.expanded : autoExpanded;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!autoExpanded) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [autoExpanded]);
  useEffect(() => {
    const reveal = (event: Event) => {
      const detail = (
        event as CustomEvent<{ runId?: string; actionId?: string }>
      ).detail;
      if (detail?.runId === run.id)
        setDisclosure({
          active: autoExpanded,
          expanded: true,
          actionId: detail.actionId,
        });
    };
    window.addEventListener(revealRunEvent, reveal);
    return () => window.removeEventListener(revealRunEvent, reveal);
  }, [run.id, autoExpanded]);
  const parts = data.parts.filter(
    (part) => part.type !== "runoza-tool" || !pending.has(part.data.actionId),
  );
  const textOnly = !hasTool && hasAttempts && !needsInput;
  const label = model.active
    ? [
        "queued",
        "waiting_environment",
        "waiting_device",
        "compacting",
        "compaction_pending",
      ].includes(model.state)
      ? model.label
      : textOnly && run.recovery_count
        ? ru
          ? `Восстановление ответа · попытка ${run.recovery_count}`
          : translate(
              locale,
              "Recovering response · attempt {0}",
              run.recovery_count,
            )
        : textOnly
          ? ru
            ? "Модель готовит ответ…"
            : translate(locale, "Generating response…")
          : ru
            ? "Выполняю…"
            : translate(locale, "Working…")
    : state === "error"
      ? ru
        ? "Ошибка выполнения"
        : translate(locale, "Run error")
      : state === "cancelled"
        ? ru
          ? "Остановлено"
          : translate(locale, "Stopped")
        : textOnly && run.mode === "code"
          ? ru
            ? "Ответ без инструментов"
            : translate(locale, "Response without tools")
          : ru
            ? "Ход работы"
            : translate(locale, "Work done");
  const durationMs = run.created_at
    ? Math.max(
        0,
        (run.finished_at ? Date.parse(run.finished_at) : now) -
          Date.parse(run.created_at),
      )
    : 0;
  if (!parts.length && state === "completed") return null;
  return (
    <div
      id={runAnchor(run.id)}
      tabIndex={-1}
      className="run-history-anchor transcript-work-group"
      ref={root}
    >
      <AgentRoster
        actions={activity.data?.actions ?? []}
        label={(status) => codeActionLabel(status, locale)}
      />
      <Activity
        id={run.id}
        steps={
          parts.length
            ? [
                {
                  id: "work",
                  kind: "commentary",
                  content: (
                    <>
                      <WorkDetails
                        parts={parts}
                        locale={locale}
                        actions={actions}
                        actionId={disclosure?.actionId}
                      />
                    </>
                  ),
                },
              ]
            : []
        }
        renderStep={(step) =>
          step.kind === "commentary" ? step.content : null
        }
        className="transcript-activity"
        state={state}
        durationMs={durationMs}
        label={[label, runDuration(run, locale, now)]
          .filter(Boolean)
          .join(" · ")}
        currentAction={{ label, icon: <Icon data={Gear} size={14} /> }}
        expanded={expanded}
        onExpandedChange={(value) =>
          setDisclosure({ active: autoExpanded, expanded: value })
        }
        attention={
          pending.size || (run.error_code && !run.dismissed) ? (
            <div
              className="transcript-attention"
              onFocusCapture={(event) => {
                attentionFocus.current = event.target;
              }}
            >
              {[...pending].map((id) => (
                <CodeActivity
                  key={id}
                  api={api}
                  run={run}
                  locale={locale}
                  actionId={id}
                  targetLabel={context.targetLabel}
                />
              ))}
              <RunErrorNotice
                run={run}
                locale={locale}
                onDismiss={context.onDismissError}
              />
            </div>
          ) : undefined
        }
      />
    </div>
  );
}

function WorkDetails({
  parts,
  locale,
  actions,
  actionId,
}: {
  parts: WorkPart[];
  locale: Language;
  actions: ReadonlyMap<string, CodeAction>;
  actionId?: string;
}) {
  const groups: (SingleActionPart[] | Exclude<WorkPart, SingleActionPart>)[] =
    [];
  for (const part of parts) {
    const last = groups.at(-1);
    if (part.type !== "runoza-tool") groups.push(part);
    else if (Array.isArray(last)) last.push(part);
    else groups.push([part]);
  }
  return (
    <div className="transcript-work-details">
      {groups.map((part) =>
        Array.isArray(part) ? (
          <OperationGroup
            key={part[0]!.id}
            parts={part}
            locale={locale}
            actions={actions}
            actionId={actionId}
          />
        ) : (
          <MarkdownRenderer
            key={part.id}
            content={part.type === "text" ? part.data.text : part.data.content}
            transformOptions={markdownOptions}
            openLinksInNewTab
          />
        ),
      )}
    </div>
  );
}

const operationLabels = localize({
  ru: {
    command: "Команды",
    mcp: "Вызовы MCP",
    browser: "Браузер",
    search: "Веб-поиск",
    computer: "Компьютер",
    read: "Чтение файлов",
    write: "Запись файлов",
    agent: "Субагенты",
    other: "Операции",
  },
  en: {
    command: "Commands",
    mcp: "MCP calls",
    browser: "Browser",
    search: "Web search",
    computer: "Computer",
    read: "File reads",
    write: "File writes",
    agent: "Subagents",
    other: "Operations",
  },
});
function OperationGroup({
  parts,
  locale,
  actions,
  actionId,
}: {
  parts: SingleActionPart[];
  locale: Language;
  actions: ReadonlyMap<string, CodeAction>;
  actionId?: string;
}) {
  const revealed = Boolean(
    actionId && parts.some((p) => p.data.actionId === actionId),
  );
  const [expanded, setExpanded] = useState<boolean>();
  const open = expanded ?? revealed;
  const calls = parts.map(
    (p) => p.data.snapshot ?? actions.get(p.data.actionId),
  );
  const kinds = [...new Set(calls.map((call) => actionKind(call?.tool)))];
  const running = calls.some(
    (call) => call?.status === "running" || call?.status === "approved",
  );
  const uncertain = calls.filter(unconfirmedInput).length;
  const skipped = calls.filter(skippedCheck).length;
  const failures = calls.filter(
    (call) =>
      (call?.status === "failed" && !skippedCheck(call)) ||
      call?.status === "unknown",
  ).length;
  const ru = locale === "ru";
  return (
    <Disclosure
      expanded={open}
      keepMounted={false}
      onUpdate={setExpanded}
      summary={
        <Text color={failures || uncertain ? "warning" : "secondary"}>
          <Icon data={actionIcon(calls[0]?.tool)} size={14} />{" "}
          {kinds.map((kind) => operationLabels[locale][kind]).join(" · ")}
          {" · "}
          {parts.length}
          {running
            ? ru
              ? " · выполняются"
              : translate(locale, " · running")
            : ""}
          {uncertain
            ? ru
              ? " · без подтверждённого результата " + uncertain
              : translate(locale, " · unconfirmed ") + uncertain
            : ""}
          {skipped
            ? (ru ? " · не запущено: " : translate(locale, " · not run: ")) +
              skipped
            : ""}
          {failures
            ? ru
              ? ` · ошибок: ${failures}`
              : translate(locale, " · errors: {0}", failures)
            : ""}
        </Text>
      }
    >
      {open && parts.map((p) => <ToolPart key={p.id} part={p} />)}
    </Disclosure>
  );
}
function ThoughtPart({ part }: { part: TMessageContent }) {
  const data = part.data as {
    content: string | string[];
    title?: string;
    status: "thinking" | "thought";
  };
  return (
    <ThinkingMessageGroup
      steps={[
        {
          id: part.id ?? "thought",
          type: "reasoning",
          title: data.title,
          content: data.content,
          status: data.status,
        },
      ]}
      defaultExpanded={false}
      transformOptions={markdownOptions}
      renderSummary={() => <span>{data.title}</span>}
    />
  );
}
export const transcriptRegistry: MessageRendererRegistry = {
  "runoza-tool": { component: ToolPart },
  "runoza-tools": { component: ToolGroup },
  thinking: { component: ThoughtPart },
};
export function transcriptContent(
  message: ChatMessage,
  run: ChatRun | undefined,
  locale: Language,
): TAssistantMessageContent<ActionPart> {
  if (!message.parts) return message.content;
  const active = run && ["running", "queued"].includes(run.status);
  const parts = message.parts.flatMap(
    (
      p,
      index,
    ): Exclude<TAssistantMessageContent<ActionPart>, string | unknown[]>[] => {
      if (p.type === "tool")
        return run || p.snapshot
          ? [
              {
                id: p.id,
                type: "runoza-tool",
                data: {
                  runId: run?.id,
                  actionId: p.actionId,
                  snapshot: p.snapshot,
                },
              },
            ]
          : [];
      if (!p.text.trim()) return [];
      return [
        p.type === "text"
          ? { id: p.id, type: "text", data: { text: p.text } }
          : {
              id: p.id,
              type: "thinking",
              data: {
                content: p.text,
                title:
                  locale === "ru"
                    ? "Рассуждения"
                    : translate(locale, "Reasoning"),
                status:
                  active && index === message.parts!.length - 1
                    ? "thinking"
                    : "thought",
                defaultExpanded: false,
              },
            },
      ];
    },
  );
  // Keep the prefix mounted as tokens arrive. Only the trailing response
  // is outside the activity. A subsequent tool call makes it commentary.
  let boundary = parts.length;
  while (boundary > 0 && parts[boundary - 1]?.type === "text") boundary--;
  if (
    !boundary &&
    (!run ||
      (!active &&
        !run.error_code &&
        run.status !== "cancelled" &&
        !run.recovery_count))
  )
    return parts;
  return [
    {
      id: "work-" + message.id,
      type: "runoza-tools",
      data: {
        runId: run?.id,
        parts: parts.slice(0, boundary) as WorkPart[],
      },
    },
    ...parts.slice(boundary),
  ];
}
