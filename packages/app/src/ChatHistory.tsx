import { SaveMessage, MemoryReferences } from "./Memory.tsx";
import { answerBlocks, copyAnswer } from "@runoza/contracts";
import { widgetReferenceLabel } from "./widget-messages.ts";
import { finalText } from "./widget-context.tsx";
import { WidgetPart } from "./WidgetPart.tsx";
import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { markdownOptions } from "./markdown.ts";
import {
  AnswerFiles,
  ChatAttachment,
  AnswerText,
  resultGroups,
  type AnswerPart,
} from "./AnswerFiles.tsx";
import { FieldHelp } from "@runoza/ui";
import type { RunPlan } from "@runoza/contracts";
import { memo, useMemo, useRef, useState } from "react";
import { MessageList, type TChatMessage } from "@gravity-ui/aikit";
import {
  Button,
  CopyToClipboard,
  Disclosure,
  Flex,
  Icon,
  Select,
  Text,
} from "@gravity-ui/uikit";
import {
  Copy,
  Check,
  BranchesRight,
  Pencil,
  ArrowRotateLeft,
} from "@gravity-ui/icons";
import type { IdentityClient } from "@runoza/api-client";
import type { ChatSnapshot, ChatMessage, ChatRun } from "@runoza/contracts";
import { ConversationHistory } from "./ConversationHistory.tsx";
import {
  TranscriptProvider,
  transcriptContent,
  transcriptRegistry,
  type ActionPart,
} from "./MessageTranscript.tsx";
import { ReferenceChips } from "./revision-composer.tsx";
import { RunActivity } from "./RunActivity.tsx";
import { chatText } from "./chat-locales.ts";
import type { SourceSelection } from "./SourceEvidence.tsx";

type HistoryMessage = TChatMessage<ActionPart> & {
  original: ChatMessage;
  run?: ChatRun;
};
export const historyTransformOptions = markdownOptions;
const registry = {
  ...transcriptRegistry,
  "runoza-widget": { component: WidgetPart },
  "runoza-answer": { component: AnswerText },
};
const noRuns: ChatRun[] = [];
type Props = {
  memory?: boolean;
  api: IdentityClient;
  snapshot: ChatSnapshot;
  locale: Language;
  readOnly: boolean;
  busy: boolean;
  canRetry: boolean;
  keyboardMode: boolean;
  targetLabel?: string;
  onFork: (id: string) => void;
  onVersion: (id: string) => void;
  onEdit: (message: ChatMessage) => void;
  onRetry: (parentId?: string) => void;
  onSource: (source: SourceSelection, trigger: HTMLElement) => void;
  onError: () => void;
  onExecutePlan?: (plan: RunPlan) => Promise<unknown>;
  planDisabled?: boolean;
  onContinue?: () => void;
  onDismissError?: (runId: string) => void;
};
/** Keep the entire DOM history mounted; AIKit memoizes unchanged message rows. */
export const ChatHistory = memo(function ChatHistory({
  api,
  snapshot,
  memory,
  locale,
  readOnly,
  busy,
  canRetry,
  keyboardMode,
  targetLabel,
  onFork,
  onVersion,
  onEdit,
  onRetry,
  onSource,
  onError,
  onExecutePlan,
  planDisabled,
  onContinue,
  onDismissError,
}: Props) {
  const [expandedPrompts, setExpandedPrompts] = useState<Set<string>>(
    () => new Set(),
  );
  const activeRun = snapshot.runs.find(
    (r) => r.status === "running" || r.status === "queued",
  );
  const active = Boolean(activeRun);
  const mdxProps = useMemo(
    () => ({
      getMarkdownExtraProps: (message: TChatMessage<ActionPart>) => ({
        "data-citation-message": message.id,
        dir: "auto",
        onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
          const link =
            event.target instanceof Element ? event.target.closest("a") : null;
          const match = /^#source-(\d+)$/.exec(
            link?.getAttribute("href") ?? "",
          );
          if (!match) return;
          event.preventDefault();
          event.stopPropagation();
          const hit = (message as HistoryMessage).original.sources?.find(
            (item) => item.ordinal === Number(match[1]),
          );
          if (hit?.name && message.id && link instanceof HTMLElement)
            onSource(
              {
                message: message.id,
                ordinal: hit.ordinal,
                name: hit.name,
              },
              link,
            );
        },
      }),
    }),
    [onSource],
  );
  const location = useMemo(
    () => ({
      api,
      conversationId: snapshot.conversation.id,
      readOnly,
      desktopId: snapshot.conversation.desktop_workspace_id ?? null,
    }),
    [
      api,
      readOnly,
      snapshot.conversation.id,
      snapshot.conversation.desktop_workspace_id,
    ],
  );
  const environment = useMemo(
    () => ({}),
    [
      api,
      locale,
      memory,
      readOnly,
      busy,
      canRetry,
      location,
      mdxProps,
      active,
      onFork,
      onVersion,
      onEdit,
      onRetry,
      onError,
    ],
  );
  const cache = useRef(
    new Map<
      string,
      {
        environment: object;
        promptExpanded: boolean;
        versions: ChatRun[];
        message: HistoryMessage;
      }
    >(),
  );
  const scope = useRef(snapshot.conversation.id);
  const messages = useMemo(() => {
    if (scope.current !== snapshot.conversation.id) {
      cache.current.clear();
      scope.current = snapshot.conversation.id;
    }
    const map = new Map(snapshot.messages.map((m) => [m.id, m]));
    const runs = new Map(snapshot.runs.map((r) => [r.assistant_message_id, r]));
    const siblings = new Map<string, ChatRun[]>();
    for (const run of snapshot.runs) {
      const group = siblings.get(run.user_message_id) ?? [];
      group.push(run);
      siblings.set(run.user_message_id, group);
    }
    const branch: ChatMessage[] = [];
    const seen = new Set<string>();
    let head = snapshot.conversation.head_id;
    while (head && !seen.has(head)) {
      seen.add(head);
      const message = map.get(head);
      if (!message) break;
      branch.push(message);
      head = message.parent_id;
    }
    branch.reverse();
    const next = new Map<
      string,
      typeof cache.current extends Map<string, infer V> ? V : never
    >();
    const t = chatText(locale);
    const today = new Date().toDateString();
    const result = branch.map((m) => {
      const run = runs.get(m.id);
      const versions =
        m.role === "assistant"
          ? (siblings.get(run?.user_message_id ?? m.parent_id ?? "") ?? noRuns)
          : noRuns;
      const prior = cache.current.get(m.id);
      if (
        prior &&
        prior.environment === environment &&
        prior.promptExpanded === expandedPrompts.has(m.id) &&
        prior.message.original === m &&
        prior.message.run === run &&
        prior.versions.length === versions.length &&
        prior.versions.every((r, i) => r === versions[i])
      ) {
        next.set(m.id, prior);
        return prior.message;
      }
      const created = new Date(m.created_at);
      const timestamp =
        created.toDateString() === today
          ? created.toLocaleTimeString(locale, {
              hour: "2-digit",
              minute: "2-digit",
            })
          : created.toLocaleString(locale, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            });
      const message: HistoryMessage = {
        ...m,
        original: m,
        run,
        ...(m.role === "assistant"
          ? {
              role: "assistant" as const,
              content: transcriptContent(m, run, locale),
            }
          : {
              role: "user" as const,
              content:
                m.content.length > 800 && !expandedPrompts.has(m.id)
                  ? m.content.slice(0, 240) + "…"
                  : m.content,
              fileAttachments: (m.attachments ?? []).map((f) => ({
                id: f.id,
                name: f.name,
                mimeType: f.mediaType,
              })),
            }),
        timestamp,
        actions: [
          ...(memory && !readOnly && m.memory_mode === "write"
            ? [
                <SaveMessage
                  key="memory"
                  api={api}
                  locale={locale}
                  project={snapshot.conversation.project_id ?? undefined}
                  text={m.content}
                  id={m.id}
                />,
              ]
            : []),
          ...(m.role === "user" && m.content.length > 800
            ? [
                <Button
                  key="expand-prompt"
                  size="s"
                  view="flat"
                  aria-expanded={expandedPrompts.has(m.id)}
                  onClick={() =>
                    setExpandedPrompts((previous) => {
                      const next = new Set(previous);
                      if (next.has(m.id)) next.delete(m.id);
                      else next.add(m.id);
                      return next;
                    })
                  }
                >
                  {expandedPrompts.has(m.id)
                    ? translate(locale, "Collapse request")
                    : translate(locale, "Expand request")}
                </Button>,
              ]
            : []),
          ...(m.widget_refs ?? []).map((w, i) => (
            <Text key={"w" + i} color="secondary" title={w.excerpt}>
              <bdi>{widgetReferenceLabel(w)}</bdi> · v{w.version}
            </Text>
          )),
          ...(m.revision_references?.length
            ? [
                <ReferenceChips
                  key="revision-references"
                  references={m.revision_references}
                  locale={locale}
                />,
              ]
            : []),
          <Text
            key="time"
            variant="caption-2"
            color="secondary"
            title={new Date(m.created_at).toLocaleString(locale)}
          >
            {timestamp}
          </Text>,
          <CopyToClipboard
            key="copy"
            text={copyAnswer(finalText(m), m.widgets ?? [])}
            timeout={1600}
            onCopy={(_, success) => {
              if (!success) onError();
            }}
          >
            {(status) => {
              const copied = status === "success";
              const label = copied ? t("copied") : t("copyMarkdown");
              return (
                <Button
                  size="s"
                  view="flat"
                  aria-label={label}
                  title={label}
                  disabled={!m.content && !m.widgets?.length}
                >
                  <Icon data={copied ? Check : Copy} />
                </Button>
              );
            }}
          </CopyToClipboard>,
          <Button
            key="fork"
            size="s"
            view="flat"
            aria-label={translate(locale, "Branch in new chat")}
            title={translate(locale, "Branch in new chat")}
            disabled={readOnly || busy || active}
            onClick={() => onFork(m.id)}
          >
            <Icon data={BranchesRight} />
          </Button>,
          ...(m.role === "assistant" && versions.length > 1
            ? [
                <Select
                  key="versions"
                  size="s"
                  aria-label={translate(locale, "Response version")}
                  value={[m.id]}
                  disabled={readOnly || active}
                  options={versions.map((r, i) => ({
                    value: r.assistant_message_id,
                    content: `${i + 1} · ${r.model}`,
                  }))}
                  onUpdate={(v) => onVersion(v[0]!)}
                />,
                <FieldHelp
                  key="version-help"
                  label={translate(locale, "Response version")}
                  help={translate(
                    locale,
                    "Continue from the selected answer. Other versions remain available. In a shared project this changes the current branch for everyone.",
                  )}
                />,
              ]
            : []),
          ...(m.role === "user" ? (m.attachments ?? []) : []).map((f) => (
            <ChatAttachment
              key={f.id}
              location={location}
              file={f}
              locale={locale}
            />
          )),
          ...(m.role === "user"
            ? [
                <Button
                  key="edit"
                  size="s"
                  view="flat"
                  aria-label={t("branch")}
                  title={t("branch")}
                  disabled={readOnly || active || busy}
                  onClick={() => {
                    onEdit(m);
                  }}
                >
                  <Icon data={Pencil} />
                </Button>,
              ]
            : [
                <Button
                  key="retry"
                  size="s"
                  view="flat"
                  aria-label={t("retry")}
                  title={t("retry")}
                  disabled={readOnly || active || busy || !canRetry}
                  onClick={() => onRetry(m.parent_id ?? undefined)}
                >
                  <Icon data={ArrowRotateLeft} />
                </Button>,
              ]),
        ],
      };
      if (
        m.role === "assistant" &&
        (m.widgets?.length ||
          m.content.includes("[[widget:") ||
          m.content.includes("/a/") ||
          /\]\s*[(\[]|!\[/.test(m.content))
      ) {
        const partFor = (text: string, id?: string): AnswerPart => ({
          id,
          type: "runoza-answer",
          data: {
            text,
            location,
            message: m,
            locale,
            onCitation: mdxProps.getMarkdownExtraProps(message).onClickCapture,
          },
        });
        const content = message.content;
        if (m.widgets?.length || m.content.includes("[[widget:")) {
          const work = Array.isArray(content)
            ? content.filter((p) => p.type === "runoza-tools")
            : [];
          const active = !!run && ["running", "queued"].includes(run.status);
          const blocks = answerBlocks(finalText(m), m.widgets ?? [], active);
          message.content = [
            ...work,
            ...blocks.map(
              (b, i): ActionPart =>
                b.type === "widget"
                  ? {
                      type: "runoza-widget",
                      id: "widget-" + b.widget.key,
                      data: b.widget,
                    }
                  : partFor(
                      b.text.replaceAll(
                        "[Widget unavailable]",
                        translate(locale, "Widget unavailable"),
                      ),
                      m.id + "-text-" + i,
                    ),
            ),
          ];
        } else if (typeof content === "string")
          message.content = [partFor(content, m.id)];
        else if (Array.isArray(content))
          message.content = content.map((p) =>
            p.type === "text" ? partFor(p.data.text, p.id) : p,
          );
      }
      next.set(m.id, {
        environment,
        promptExpanded: expandedPrompts.has(m.id),
        versions,
        message,
      });
      return message;
    });
    cache.current = next;
    return result;
  }, [snapshot, environment, expandedPrompts]);
  const latest = useMemo(() => {
    const ids = new Map<string, string>();
    for (const { original } of messages)
      if (
        original.role === "assistant" &&
        (original.attachments?.length || original.artifacts?.length)
      )
        for (const path of resultGroups(original).keys())
          ids.set(path, original.id);
    return ids;
  }, [messages]);
  const currentPlan = snapshot.runs.find(
    (run) =>
      run.assistant_message_id === snapshot.conversation.head_id &&
      run.intent === "plan",
  );
  const proposalId =
    currentPlan &&
    !snapshot.runs.some((run) => run.accepted_plan?.runId === currentPlan.id)
      ? currentPlan.id
      : undefined;
  const renderAssistantFooter = useMemo(
    () => (message: TChatMessage<ActionPart>) => {
      const { run, original } = message as HistoryMessage;
      const sources = original.sources ?? [];
      return (
        <>
          {memory && !!original.memory_refs?.length && (
            <MemoryReferences
              api={api}
              locale={locale}
              project={snapshot.conversation.project_id ?? undefined}
              readOnly={readOnly}
              refs={original.memory_refs}
            />
          )}
          {Boolean(
            original.artifacts?.length || original.attachments?.length,
          ) && (
            <AnswerFiles
              location={location}
              message={original}
              locale={locale}
              latest={latest}
            />
          )}
          {sources.length > 0 && (
            <Flex wrap="wrap" gap="spacing-1" alignItems="center">
              <Text color="secondary">{translate(locale, "Sources")}</Text>
              {sources.map((hit) => (
                <Button
                  key={hit.ordinal}
                  id={"source-" + message.id + "-" + hit.ordinal}
                  view="flat"
                  size="s"
                  disabled={!hit.name}
                  onClick={(event) => {
                    if (hit.name && message.id)
                      onSource(
                        {
                          message: message.id,
                          ordinal: hit.ordinal,
                          name: hit.name,
                        },
                        event.currentTarget,
                      );
                  }}
                >
                  [{hit.ordinal}]{" "}
                  {hit.name ??
                    (locale === "ru"
                      ? ruCopy.ChatHistory.Unavailable
                      : translate(locale, "Unavailable"))}
                </Button>
              ))}
            </Flex>
          )}
          {run ? (
            <RunActivity
              api={api}
              run={run}
              locale={locale}
              targetLabel={targetLabel}
              ordered={Boolean(original.parts)}
              reasoning={original.reasoning}
              onDismissError={onDismissError}
              showPlan={run.id === proposalId}
              editablePlan={!readOnly && run.id === proposalId}
              onExecutePlan={run.id === proposalId ? onExecutePlan : undefined}
              planDisabled={planDisabled}
              onContinue={
                original.id === snapshot.conversation.head_id &&
                (run.error_code === "AGENT_STEP_LIMIT" ||
                  run.error_code === "AGENT_TIMEOUT")
                  ? onContinue
                  : undefined
              }
            />
          ) : original.reasoning ? (
            <Disclosure summary={translate(locale, "Reasoning")}>
              <pre className="reasoning-text">{original.reasoning}</pre>
            </Disclosure>
          ) : null}
        </>
      );
    },
    [
      api,
      locale,
      targetLabel,
      location,
      latest,
      onSource,
      readOnly,
      memory,
      snapshot.conversation.head_id,
      onExecutePlan,
      proposalId,
      planDisabled,
      onContinue,
      onDismissError,
    ],
  );
  return (
    <ConversationHistory
      conversationId={snapshot.conversation.id}
      locale={locale}
    >
      <TranscriptProvider
        api={api}
        runs={snapshot.runs}
        locale={locale}
        targetLabel={targetLabel}
        onDismissError={onDismissError}
      >
        <MessageList<ActionPart>
          mdxProps={mdxProps}
          scrollMode="external"
          thinkingMessageView="grouped"
          messageRendererRegistry={registry}
          messages={messages}
          renderAssistantFooter={renderAssistantFooter}
          status={
            activeRun
              ? activeRun.status === "queued"
                ? "submitted"
                : "streaming"
              : "ready"
          }
          transformOptions={historyTransformOptions}
          openMarkdownLinksInNewTab
          showTimestamp={false}
          showActionsOnHover={!keyboardMode}
          showAvatar={false}
          className="conversation-messages"
        />
      </TranscriptProvider>
    </ConversationHistory>
  );
});
