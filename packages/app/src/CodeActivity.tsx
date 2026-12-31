import { messagePair } from "@runoza/ui/language";
import { ruCopy } from "./locales/ru-labels.ts";
import { ruCodeActivity } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate, localizedPair, localize } from "@runoza/ui/language";
import { FieldLabel } from "@runoza/ui";
import { AgentActivity, agentInfo, isAgent } from "./AgentActivity.tsx";
import { reviewReason } from "./reviewReason.ts";
import { skippedCheck } from "@runoza/contracts";
import { approvalClient, renewSession } from "./approval-session.ts";
import {
  ChevronDown,
  FileText,
  Gear,
  PencilToLine,
  PersonWorker,
  PlugConnection,
  Terminal,
  Globe,
  Display,
} from "@gravity-ui/icons";
import { ReadBatchActivity } from "./ReadBatchActivity.tsx";
import { RunChangesButton, changeTools } from "./RunChanges.tsx";
import { ToolQuestionForm } from "./ToolQuestionForm.tsx";
import { groupLabel, groupHelp } from "./permission-groups.ts";
import { groupPermission, permissionPattern } from "@runoza/contracts";
import { ToolMessage } from "@gravity-ui/aikit";
import { useLayoutEffect, useState } from "react";
import { useRunActivity } from "./useRunActivity.ts";
import {
  actionAnchor,
  actionResource,
  actionInput,
  actionOutput,
} from "./run-presentation.ts";
import { ActionVerification } from "./ActionVerification.tsx";
import {
  Alert,
  Box,
  Button,
  Card,
  Disclosure,
  Menu,
  MenuItem,
  MenuDivider,
  TextInput,
  Flex,
  Loader,
  Icon,
  Text,
} from "@gravity-ui/uikit";
import type { ChatRun, CodeAction } from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
const labels = localize({
  ru: ruCodeActivity,
  en: {
    title: "Code execution",
    execute: "Command",
    write_file: "Write file",
    edit_file: "Edit file",
    analyze_image: "Analyze image",
    generate_image: "Generate image",
    create_mask: "Create image mask",
    edit_image: "Edit image",
    read_file: "Read file",
    workspace_list: "List files",
    plan_update: "Update plan",
    transcribe_audio: "Transcribe recording",
    audioHelp:
      "The recording will be sent to the dictation provider. The agent will receive the transcript.",
    publish_file: "Save file",
    pending: "Approval required",
    approved: "Approved",
    denied: "Declined",
    running: "Running",
    completed: "Completed",
    failed: "Failed",
    unknown: "Result unconfirmed — no automatic retry",
    cancelled: "Cancelled",
    waiting_environment: "Waiting for an available environment",
    waiting_approval: "Waiting for approval",
    released: "Run finished",
    allow: "Allow once",
    deny: "Decline",
    download: "Download file",
    help: "This action runs in the location selected under Work in. Local execution requires a one-time permission for the selected folder.",
    fileHelp:
      "Participants can download the file. Personal workspaces use links. Projects keep a copy.",
    queued: "Queued",
    read_batch: "Parallel reads",
    research_readonly: "Subagent",
    run_subagent: "Subagent",
    run_skill: "Skill",
    send_message: "Message to subagent",
    send_to_parent: "Message to parent",
    wait_for_agent: "Waiting for subagent",
    tools_search: "Tool search",
    history_read: "Saved result",
    skills_publish: "Publish to organization catalog",
    skills_install: "Install from catalog",
    skills_search: "Search skills",
    skills_read: "Read skill",
    skills_resource: "Skill resource",
    skills_copy: "Copy skill resource",
    mcp_search: "Search MCP tools",
    mcp_schema: "MCP tool schema",
    mcp_list: "MCP · list tools",
    web_search: "Search the web",
    web_read: "Read web source",
    mcp_call: "MCP · call tool",
    computer_request_access: "Computer · request app access",
    computer_windows: "Computer · shared windows",
    computer_select: "Computer · select window",
    computer_launch: "Computer · launch app",
    computer_view: "Computer · observe window",
    computer_focus: "Computer · focus window",
    computer_find: "Computer · find element",
    computer_focus_element: "Computer · focus element",
    computer_action: "Computer · element action",
    computer_wait: "Computer · wait for text",
    computer_pointer: "Computer · pointer",
    computer_wheel: "Computer · wheel",
    computer_drag: "Computer · drag",
    computer_type: "Computer · type text",
    computer_key: "Computer · keyboard shortcut",
    computer_read: "Computer · read text",
    computer_snapshot: "Computer · read window",
    computer_screenshot: "Computer · capture window",
    computer_click: "Computer · click",
    computer_fill: "Computer · replace text",
    computer_press: "Computer · press key",
    computer_scroll: "Computer · scroll",
    browser_navigate: "Browser · open page",
    browser_snapshot: "Browser · read page",
    browser_wait: "Browser · wait for result",
    browser_press: "Browser · press key",
    browser_scroll: "Browser · scroll",
    browser_drag: "Browser · drag element",
    browser_tab_list: "Browser · list tabs",
    browser_tab_open: "Browser · open tab",
    browser_tab_select: "Browser · switch tab",
    browser_tab_close: "Browser · close tab",
    browser_history: "Browser · tab history",
    browser_hover: "Browser · hover",
    browser_select_option: "Browser · select option",
    browser_click: "Browser · click element",
    browser_fill: "Browser · fill field",
    browser_screenshot: "Browser · take screenshot",
    owner: "Only the person who started this run can approve.",
    error: "Could not refresh the activity. Please try again.",
    retry: "Refresh",
    exit: "Exit code",
    loading: "Loading activity",
  },
});
export function codeActionLabel(key: string, locale: Language) {
  return (labels[locale] as Record<string, string>)[key] ?? key;
}
export function CodeActivity({
  api,
  run,
  locale,
  actionId,
  targetLabel,
}: {
  api: IdentityClient;
  run: ChatRun;
  locale: Language;
  actionId?: string;
  targetLabel?: string;
}) {
  const t = (key: string) => codeActionLabel(key, locale);
  const [decisionError, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [scopeSelection, setScopeSelection] = useState({
      actionId: "",
      value: "once",
    });
  const active = ["queued", "running"].includes(run.status);
  const query = useRunActivity(api, run);
  const data = query.data
    ? {
        ...query.data,
        actions: actionId
          ? query.data.actions.filter((a) => a.id === actionId)
          : query.data.actions,
      }
    : null;
  const [focusDecision, setFocusDecision] = useState<{
    actionId: string;
    runId: string;
    trigger: Element | null;
  } | null>(null);
  useLayoutEffect(() => {
    if (!focusDecision) return;
    if (focusDecision.runId !== run.id) {
      setFocusDecision(null);
      return;
    }
    const action = query.data?.actions.find(
      (a) => a.id === focusDecision.actionId,
    );
    if (action?.status === "pending" && active) return;
    // Wait for the replacement action anchor to be committed. A refetch promise
    // and an animation frame can both finish before React applies the new data.
    if (
      document.activeElement === focusDecision.trigger ||
      document.activeElement === document.body
    ) {
      document
        .getElementById(actionAnchor(focusDecision.actionId))
        ?.focus({ preventScroll: true });
    }
    setFocusDecision(null);
  }, [focusDecision, query.data, run.id, active]);
  const error = decisionError || query.isError;
  async function decide(
    a: CodeAction,
    allow: boolean,
    block = false,
    navigation = false,
  ) {
    setBusy(true);
    setError(false);
    const trigger = document.activeElement;
    try {
      await api.request("/runs/" + run.id + "/approval", "POST", {
        actionId: a.id,
        allow,
        ...(navigation ? { navigation: true } : {}),
        ...(!allow && current?.feedback?.trim()
          ? { feedback: current.feedback.trim() }
          : {}),
        ...(block ? { block: true } : {}),
        ...(allow && scope !== "once" && duration !== "month"
          ? {
              duration,
              ...(duration === "session" ? { clientId: approvalClient } : {}),
            }
          : {}),
        ...(muted ? { mute: true } : {}),
        scope: block
          ? "conversation"
          : allow
            ? scope.replace(/^(group|browse|controls)-/, "")
            : "once",
        match:
          allow && grouped
            ? scope.split("-")[0]
            : allow && scope !== "once" && permissionPattern(a.tool, a.input)
              ? "related"
              : "exact",
      });
      if (allow && scope !== "once" && duration === "session")
        renewSession(api);
      await query.refetch();
      setFocusDecision({ actionId: a.id, runId: run.id, trigger });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const [takeover, setTakeover] = useState<string | null>(null);
  const pending = data?.actions.find((a) => a.status === "pending");
  const scope =
    scopeSelection.actionId === pending?.id ? scopeSelection.value : "once";
  const setScope = (value: string) => {
    if (value === "once") update({ duration: "month" });
    setScopeSelection({ actionId: pending?.id ?? "", value });
  };
  const pattern = pending
    ? permissionPattern(pending.tool, pending.input)
    : null;
  const group = pending ? groupPermission(pending.tool, pending.input) : null;
  const grouped = scope.includes("-");
  const siteGroup = group?.kind === "site" && data?.browserScope ? group : null;
  const selection =
    siteGroup &&
    (scope === "browse-conversation" || scope === "controls-conversation")
      ? {
          kind: "browse" as const,
          origin: siteGroup.origin,
          controls: scope === "controls-conversation",
        }
      : group;

  const groupOptions = group
    ? [
        {
          value: "group-conversation",
          content: translate(locale, "Chat · ") + groupLabel(group, locale),
        },
        ...(siteGroup
          ? [false, true].map((controls) => ({
              value: controls ? "controls-conversation" : "browse-conversation",
              content: groupLabel(
                { kind: "browse", origin: siteGroup.origin, controls },
                locale,
              ),
            }))
          : []),
        ...(data?.localWorkspace && group.kind !== "site"
          ? [
              {
                value: "group-workspace",
                content:
                  translate(locale, "All folder chats · ") +
                  groupLabel(group, locale),
              },
            ]
          : []),
      ]
    : [];
  const [options, change] = useState<{
    id: string;
    duration?: string;
    mute?: boolean;
    skip?: boolean;
    feedback?: string;
    block?: boolean;
  }>({ id: "" });
  const current = options.id === pending?.id ? options : undefined;
  const duration = current?.duration ?? "month",
    muted = !!current?.mute;
  const update = (patch: Partial<typeof options>) =>
    change({ id: pending!.id, ...current, ...patch });
  const ru = locale === "ru";
  const browser = pending?.tool.startsWith("browser_");
  const computer = pending?.tool.startsWith("computer_");
  const remember = !computer && (!browser || group?.kind === "site");
  const suggestion =
    data?.suggestion?.actionId === pending?.id ? data?.suggestion : undefined;
  const canSave =
    (!suggestion || suggestion.count !== undefined) &&
    ![
      "UNTRUSTED_INSTRUCTIONS",
      "PRIVATE_TRANSFER",
      "READ_ONLY_REQUEST",
      "OUTSIDE_REQUEST",
      "PROTECTED_PATH",
      "DESTRUCTIVE_COMMAND",
      "EXTERNAL_EFFECT",
    ].includes(pending?.approval_reason ?? "");
  const repeated = (suggestion?.count ?? 0) >= 3;
  const recommend =
    remember &&
    canSave &&
    !current?.skip &&
    !muted &&
    !suggestion?.muted &&
    repeated;
  const patternLabel =
    pattern?.kind === "command"
      ? pattern.prefix.join(" ") + " …"
      : pattern?.kind === "file"
        ? pattern.path
        : null;
  const scopes = [
    ...(!browser
      ? [
          {
            value: "conversation",
            content:
              (patternLabel ?? translate(locale, "Same action")) +
              translate(locale, " · this conversation"),
          },
          ...(data?.localWorkspace
            ? [
                {
                  value: "workspace",
                  content:
                    (patternLabel ?? translate(locale, "Same action")) +
                    translate(locale, " · this folder"),
                },
              ]
            : []),
        ]
      : []),
    ...groupOptions,
  ];
  const durations = [
    {
      value: "run",
      label: translate(locale, "This run"),
    },
    ...(approvalClient
      ? [
          {
            value: "session",
            label: translate(locale, "Until this window closes"),
          },
        ]
      : []),
    { value: "month", label: translate(locale, "30 days") },
    {
      value: "always",
      label: translate(locale, "Until revoked"),
    },
  ];
  const detail = (a: CodeAction) => (
    <Flex direction="column" gap="spacing-2" paddingBlockStart="spacing-2">
      {isAgent(a.tool) ? (
        <AgentActivity action={a} locale={locale} />
      ) : (
        <pre className="code-output" tabIndex={0} aria-label={t(a.tool)}>
          {actionInput(a)}
        </pre>
      )}
      {a.tool === "read_batch" && (
        <ReadBatchActivity
          output={a.output}
          status={a.status}
          locale={locale}
          label={t}
        />
      )}
      {a.output && !isAgent(a.tool) && a.tool !== "read_batch" && (
        <pre className="code-output" tabIndex={0} aria-label={t("title")}>
          {a.tool === "publish_file" ? t(a.status) : actionOutput(a, locale)}
        </pre>
      )}
      {a.approval_source && (
        <Text variant="caption-2" color="secondary">
          {a.approval_source === "full"
            ? translate(locale, "Full access for this run")
            : a.approval_source === "rule"
              ? translate(locale, "Approved by a saved permission")
              : a.approval_source === "arbiter"
                ? translate(locale, "Reviewed by the approval model")
                : translate(locale, "User decision")}
          {a.status === "pending" && a.approval_source === "arbiter"
            ? translate(locale, " · your approval is required")
            : ""}
        </Text>
      )}
      {a.reviewer_usage && (
        <Text color="secondary" variant="caption-2">
          {translate(locale, "Reviewer")}: {a.reviewer_usage.totalTokens}{" "}
          {translate(locale, "tokens")}
          {a.reviewer_elapsed_ms != null
            ? " · " + (a.reviewer_elapsed_ms / 1000).toFixed(1) + " s"
            : ""}
        </Text>
      )}
      {a.approval_reason && (
        <Text variant="caption-2" color="secondary">
          {approvalReason(a.approval_reason, locale)}
        </Text>
      )}
      {a.exit_code !== null && (
        <Text color="secondary">
          {t("exit")}: {a.exit_code}
        </Text>
      )}
      {a.file_id && (
        <Button href={api.url("/files/" + a.file_id + "/content")}>
          {t("download")}
        </Button>
      )}
    </Flex>
  );
  if (data && !data.actions.length && !active) return null;
  return (
    <Box className="code-activity">
      <Flex direction="column" gap="spacing-3">
        {data?.questions
          ?.filter((q) => !actionId || q.actionId === actionId)
          .map((q) => (
            <ToolQuestionForm
              key={q.id}
              api={api}
              runId={run.id}
              question={q}
              locale={locale}
              refresh={() => void query.refetch()}
            />
          ))}
        {error && (
          <Alert
            theme="danger"
            title={t("error")}
            actions={
              <Button onClick={() => void query.refetch()}>{t("retry")}</Button>
            }
          />
        )}
        {!data && !error && (
          <Flex gap="spacing-2">
            <Loader size="s" />
            <Text>{t("loading")}</Text>
          </Flex>
        )}
        {pending && active && (
          <div
            id={actionAnchor(pending.id)}
            className="run-action-anchor"
            tabIndex={-1}
          >
            <Card view="outlined" className="agent-approval-card">
              <Box padding="spacing-4">
                <Flex direction="column" gap="spacing-3">
                  <Flex gap="spacing-1" direction="column">
                    <Text
                      as="div"
                      variant="subheader-2"
                      className="agent-approval-resource"
                    >
                      {codeActionTitle(pending, locale)}
                      {computer &&
                        computerTarget(pending, query.data?.actions ?? [])}
                    </Text>
                    {!pending.tool.startsWith("mcp_") && (
                      <Text
                        color="secondary"
                        variant="caption-2"
                        className="agent-wrap"
                      >
                        {computer
                          ? pending.tool === "computer_screenshot"
                            ? translate(
                                locale,
                                "The shared Mac window image will be saved in chat and may be sent to the model",
                              )
                            : translate(locale, "Shared Mac window")
                          : browser
                            ? translate(locale, "Built-in browser · active tab")
                            : (targetLabel ??
                              (data?.localWorkspace
                                ? translate(locale, "Selected local folder")
                                : translate(locale, "Runóza server")))}
                      </Text>
                    )}
                  </Flex>
                  {pending.tool === "transcribe_audio" && (
                    <Text color="secondary" variant="caption-2">
                      {t("audioHelp")}
                    </Text>
                  )}
                  {pending.tool === "publish_file" && (
                    <Text color="secondary" variant="caption-2">
                      {t("fileHelp")}
                    </Text>
                  )}
                  {pending.review_state === "completed" &&
                    pending.approval_reason && (
                      <Flex direction="column" gap="spacing-1">
                        <Text variant="subheader-1">
                          {translate(locale, "Why approval is needed")}
                        </Text>
                        <Text className="agent-wrap">
                          {reviewReason(pending.review?.reason, locale) ??
                            approvalReason(pending.approval_reason, locale)}
                        </Text>
                        {pending.review && (
                          <Text color="secondary" variant="caption-2">
                            {locale === "ru"
                              ? ruCopy.CodeActivity.risk +
                                {
                                  low: ruCopy.CodeActivity.low,
                                  medium: ruCopy.CodeActivity.medium,
                                  high: ruCopy.CodeActivity.high,
                                }[pending.review.risk]
                              : translate(locale, "Risk · ") +
                                pending.review.risk}
                            {pending.review.stage === 2
                              ? translate(locale, " · backup reviewer")
                              : ""}
                          </Text>
                        )}
                      </Flex>
                    )}
                  <Disclosure
                    summary={translate(locale, "Action parameters and details")}
                  >
                    {detail(pending)}
                  </Disclosure>
                  {pending.review_state === "reviewing" &&
                  takeover !== pending.id ? (
                    <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                      <Loader size="s" />
                      <Text>
                        {translate(
                          locale,
                          "The reviewer is checking this action…",
                        )}
                      </Text>
                      {data?.canApprove && (
                        <Button onClick={() => setTakeover(pending.id)}>
                          {translate(locale, "Review myself")}
                        </Button>
                      )}
                    </Flex>
                  ) : data?.canApprove ? (
                    <Flex direction="column" gap="spacing-3">
                      {recommend && scope === "once" && (
                        <Flex wrap="wrap" alignItems="center" gap="spacing-1">
                          <Text color="secondary">
                            {translate(
                              locale,
                              "Use the button menu to remember this permission.",
                            )}
                          </Text>
                          <Button
                            view="flat"
                            onClick={() => update({ mute: true })}
                          >
                            {translate(locale, "Don’t suggest again")}
                          </Button>
                        </Flex>
                      )}
                      {scope !== "once" && (
                        <Text variant="subheader-1" className="agent-wrap">
                          {scopes.find((item) => item.value === scope)?.content}
                        </Text>
                      )}
                      <Text variant="caption-2" color="secondary">
                        {computer && suggestion?.navigation
                          ? translate(
                              locale,
                              "Allow navigation only in this window until disconnected. Typing, saving and sending are excluded.",
                            )
                          : scope === "once"
                            ? translate(
                                locale,
                                "Only this action with these parameters. No permission is saved.",
                              )
                            : grouped && selection
                              ? groupHelp(
                                  selection,
                                  locale,
                                  scope === "group-workspace",
                                )
                              : pattern?.kind === "file"
                                ? translate(
                                    locale,
                                    "Remembers this file and operation, including later content changes. Other files are excluded. Revoke in account settings.",
                                  )
                                : pattern?.kind === "command"
                                  ? translate(
                                      locale,
                                      "Allows {0} with different arguments in this scope. Shell chains, substitutions and redirections are excluded. Revoke in account settings.",
                                      patternLabel,
                                    )
                                  : translate(
                                      locale,
                                      "Remembers exact parameters. Use Approve for me to review command variations. Revoke in account settings.",
                                    )}
                      </Text>
                      {scope !== "once" && (
                        <Text variant="caption-2">
                          {translate(locale, "Duration · ") +
                            (ru
                              ? ({
                                  run: ruCopy.CodeActivity.run,
                                  session: ruCopy.CodeActivity.session,
                                  month: ruCopy.CodeActivity.month,
                                  always: ruCopy.CodeActivity.always,
                                } as Record<string, string>)
                              : ({
                                  run: "this run",
                                  session:
                                    "until closed or disconnected for a minute",
                                  month: "30 days",
                                  always: "until revoked",
                                } as Record<string, string>))[duration]}
                        </Text>
                      )}
                      <Disclosure
                        summary={translate(locale, "Explain a refusal")}
                      >
                        <FieldLabel
                          label={translate(locale, "Comment")}
                          help={translate(
                            locale,
                            "Optional. If you decline, the agent receives up to 320 characters of feedback. Suggest what to do instead.",
                          )}
                        />
                        <TextInput
                          controlProps={{
                            "aria-label": translate(locale, "Comment"),
                          }}
                          value={current?.feedback ?? ""}
                          onUpdate={(feedback) =>
                            update({ feedback: feedback.slice(0, 320) })
                          }
                          placeholder={translate(
                            locale,
                            "Why should the agent skip this?",
                          )}
                        />
                      </Disclosure>
                      {current?.block ? (
                        <Flex direction="column" gap="spacing-2">
                          <Text>
                            {translate(
                              locale,
                              "Deny and block these exact parameters in this chat until revoked, even with full access?",
                            )}
                          </Text>
                          <Flex gap="spacing-2">
                            <Button
                              view="outlined-danger"
                              disabled={busy}
                              onClick={() => void decide(pending, false, true)}
                            >
                              {translate(locale, "Block")}
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => update({ block: false })}
                            >
                              {translate(locale, "Back")}
                            </Button>
                          </Flex>
                        </Flex>
                      ) : (
                        <Flex gap="spacing-2" wrap="wrap">
                          <Flex>
                            <Button
                              view="action"
                              pin={remember ? "round-brick" : undefined}
                              disabled={
                                busy ||
                                (scope !== "once" &&
                                  (!canSave ||
                                    !scopes.some(
                                      (item) => item.value === scope,
                                    )))
                              }
                              onClick={() => void decide(pending, true)}
                            >
                              {scope === "once"
                                ? t("allow")
                                : translate(locale, "Allow and remember")}
                            </Button>
                            {remember && (
                              <Menu
                                key={pending.id}
                                placement="top-end"
                                trigger={
                                  <Button
                                    pin="brick-round"
                                    view="action"
                                    disabled={busy}
                                    aria-label={translate(
                                      locale,
                                      "Approval options",
                                    )}
                                  >
                                    <Icon data={ChevronDown} size={14} />
                                  </Button>
                                }
                              >
                                {canSave && (
                                  <>
                                    <MenuItem
                                      selected={scope === "once"}
                                      onClick={() => setScope("once")}
                                    >
                                      {t("allow")}
                                    </MenuItem>
                                    <MenuDivider />
                                    {durations.map((item) => (
                                      <MenuItem
                                        key={item.value}
                                        selected={
                                          scope !== "once" &&
                                          duration === item.value
                                        }
                                        onClick={() => {
                                          if (scope === "once")
                                            setScope(scopes[0]!.value);
                                          update({ duration: item.value });
                                        }}
                                      >
                                        {item.label}
                                      </MenuItem>
                                    ))}
                                    <MenuDivider />
                                    {scopes.map((item) => (
                                      <MenuItem
                                        key={item.value}
                                        selected={scope === item.value}
                                        onClick={() => setScope(item.value)}
                                      >
                                        <span className="approval-option">
                                          {item.content}
                                        </span>
                                      </MenuItem>
                                    ))}
                                    <MenuDivider />
                                  </>
                                )}
                                <MenuItem
                                  theme="danger"
                                  onClick={() =>
                                    update({ skip: true, block: true })
                                  }
                                >
                                  {translate(
                                    locale,
                                    "Block this action in chat…",
                                  )}
                                </MenuItem>
                              </Menu>
                            )}
                          </Flex>
                          {computer && suggestion?.navigation && (
                            <Button
                              disabled={busy}
                              onClick={() =>
                                void decide(pending, true, false, true)
                              }
                            >
                              {translate(
                                locale,
                                "Navigation until disconnected",
                              )}
                            </Button>
                          )}
                          <Button
                            disabled={busy}
                            onClick={() => void decide(pending, false)}
                          >
                            {t("deny")}
                          </Button>
                        </Flex>
                      )}
                    </Flex>
                  ) : (
                    <Text>{t("owner")}</Text>
                  )}
                </Flex>
              </Box>
            </Card>
          </div>
        )}
        {data && (
          <Flex direction="column" gap="spacing-2">
            {!data.actions.length && (
              <Text color="secondary">{t(data.state ?? "running")}</Text>
            )}
            {data.actions
              .filter((a) => a.id !== pending?.id || !active)
              .map((a) => (
                <div
                  key={a.id}
                  id={actionAnchor(a.id)}
                  tabIndex={-1}
                  className="run-action-anchor"
                >
                  <ToolMessage
                    view="compact"
                    secondaryText={
                      unconfirmedInput(a) ||
                      ["failed", "cancelled"].includes(a.status)
                        ? undefined
                        : t(a.status)
                    }
                    toolName={codeActionTitle(a, locale)}
                    toolIcon={<Icon data={actionIcon(a.tool)} size={14} />}
                    className="transcript-operation"
                    status={
                      unconfirmedInput(a) || skippedCheck(a)
                        ? "cancelled"
                        : a.status === "completed"
                          ? "success"
                          : ["failed", "unknown"].includes(a.status)
                            ? "error"
                            : ["denied", "cancelled"].includes(a.status)
                              ? "cancelled"
                              : "loading"
                    }
                    bodyContent={
                      <>
                        {detail(a)}{" "}
                        {changeTools.has(a.tool) && (
                          <RunChangesButton
                            api={api}
                            run={run}
                            locale={locale}
                            actionId={a.id}
                          />
                        )}
                      </>
                    }
                    autoCollapseOnSuccess
                    autoCollapseOnCancelled
                  />
                  <ActionVerification action={a} locale={locale} />
                </div>
              ))}
          </Flex>
        )}
      </Flex>
    </Box>
  );
}

export function approvalReason(reason: string, locale: Language) {
  const reasons: Record<string, [string, string]> = {
    OUTSIDE_REQUEST: messagePair("This action may go beyond your request."),
    READ_ONLY_REQUEST: messagePair(
      "The request restricts changes. Check this action.",
    ),
    EXPLICIT_BLOCK: messagePair("Blocked by your rule"),
    PRIVATE_TRANSFER: messagePair("The payload may contain secrets."),
    TRUSTED_CAPABILITY: messagePair("Allowed by trust settings"),
    DESTRUCTIVE_COMMAND: messagePair(
      "This command may remove data, change permissions or affect an external system.",
    ),
    PROTECTED_PATH: messagePair("This changes a protected project file."),
    EXTERNAL_EFFECT: messagePair(
      "This method could change external data or expose secrets.",
    ),
    UNTRUSTED_INSTRUCTIONS: messagePair(
      "Retrieved data contains untrusted instructions. Review the action before running it.",
    ),
    LOCAL_CONSENT_REQUEST: messagePair(
      "Request sent to the Mac. Access requires local confirmation.",
    ),
    SHARED_WINDOW: messagePair("Allowed when sharing this window"),
    FULL_ACCESS_RUN: messagePair(
      "Allowed by the mode explicitly selected for this run",
    ),
    POLICY_REQUIRES_HUMAN: messagePair(
      "This action is outside the automatic approval scope",
    ),
    ARBITER_ALLOWED: messagePair("The reviewer approved this exact action"),
    ARBITER_DENIED: messagePair(
      "The reviewer did not approve safety; your decision is required",
    ),
    ARBITER_TIMEOUT: messagePair("The reviewer timed out; please decide"),
    ARBITER_INVALID_RESPONSE: messagePair(
      "Invalid reviewer response; please decide",
    ),
    ARBITER_UNCERTAIN: messagePair("The reviewer needs a human decision"),
    ARBITER_OUTPUT_BUDGET: messagePair(
      "The reviewer output limit is below the model thinking budget; increase it in Settings",
    ),
    ARBITER_FAILED: messagePair(
      "Review failed or timed out; your decision is required",
    ),
    ARBITER_UNAVAILABLE: messagePair("The review model is unavailable"),
    ARBITER_BUDGET: messagePair("The review budget for this run is exhausted"),
    POLICY_CHANGED: messagePair("The policy changed during review"),
    RULE_REVOKED: messagePair("The saved permission was revoked"),
    RELATED_SCOPE_MATCH: messagePair("Matched a saved permission rule"),
    EXACT_SCOPE_MATCH: messagePair("Matched an exact saved action and scope"),
    USER_APPROVED: messagePair("Approved by the user"),
    USER_DENIED: messagePair("Declined by the user"),
    RUN_CANCELLED: messagePair("The run was cancelled"),
  };
  return (
    localizedPair(locale, reasons[reason]) ??
    translate(locale, "Your decision is required")
  );
}

export function actionKind(tool?: string) {
  if (tool === "web_search" || tool === "web_read") return "search";
  if (tool === "execute") return "command";
  if (tool?.startsWith("mcp_")) return "mcp";
  if (tool?.startsWith("computer_")) return "computer";
  if (tool?.startsWith("browser_")) return "browser";
  if (
    tool &&
    (isAgent(tool) ||
      [
        "research_readonly",
        "send_message",
        "send_to_parent",
        "wait_for_agent",
      ].includes(tool))
  )
    return "agent";
  if (tool === "write_file" || tool === "edit_file" || tool === "skills_copy")
    return "write";
  if (
    tool === "read_file" ||
    tool === "read_batch" ||
    tool === "workspace_list"
  )
    return "read";
  return "other";
}
const actionIcons = {
  search: Globe,
  command: Terminal,
  mcp: PlugConnection,
  browser: Globe,
  computer: Display,
  agent: PersonWorker,
  write: PencilToLine,
  read: FileText,
  other: Gear,
};
export function actionIcon(tool?: string) {
  return actionIcons[actionKind(tool)];
}

function computerTarget(action: CodeAction, actions: CodeAction[]) {
  try {
    const { snapshot, ref, id } = JSON.parse(action.input);
    if (id) {
      const inventory = actions.find(
        (a) =>
          a.tool === "computer_windows" &&
          a.status === "completed" &&
          a.output?.includes(id),
      );
      const entry = JSON.parse(inventory?.output ?? "").windows?.find(
        (w: { id: string }) => w.id === id,
      );
      return entry ? " · " + String(entry.label).slice(0, 120) : null;
    }
    if (!snapshot) return null;
    const observation = actions.find(
      (a) =>
        a.tool.startsWith("computer_") &&
        a.status === "completed" &&
        a.output?.includes(snapshot),
    );
    const { elements, window } = JSON.parse(observation?.output ?? "");
    if (!ref && window) return " · " + String(window).slice(0, 120);
    const target = elements.find((e: { ref: number }) => e.ref === ref);
    if (!target) return null;
    const name =
      target.title || target.label || target.placeholder || target.role;
    return (
      " · " + String(name).slice(0, 100) + " · " + String(window).slice(0, 120)
    );
  } catch {
    return null;
  }
}
export function unconfirmedInput(action?: CodeAction) {
  if (
    action?.status !== "completed" ||
    !action.tool.startsWith("computer_") ||
    !action.output?.includes('"effect"')
  )
    return false;
  try {
    return ["unchanged", "unknown"].includes(JSON.parse(action.output).effect);
  } catch {
    return false;
  }
}
export function codeActionTitle(action: CodeAction, locale: Language) {
  const info = agentInfo(action);
  if (info)
    return (
      codeActionLabel(action.tool, locale) +
      " · " +
      (info.parent === "main" ? "" : info.parent + " → ") +
      info.name
    );
  const title = actionTitle(action, locale);
  return action.agent_name ? action.agent_name + " · " + title : title;
}
function actionTitle(action: CodeAction, locale: Language) {
  const ru = locale === "ru";
  let label = codeActionLabel(action.tool, locale);
  if (action.tool.startsWith("computer_")) {
    if (
      action.status === "running" &&
      [
        "computer_click",
        "computer_action",
        "computer_pointer",
        "computer_fill",
        "computer_key",
        "computer_type",
      ].includes(action.tool)
    )
      label += " · " + translate(locale, "Checking result");
    if (
      action.status === "failed" &&
      /^COMPUTER_(?:STALE_SNAPSHOT|FOCUS_REQUIRED|USER_SWITCH)/.test(
        action.output ?? "",
      )
    )
      label += " · " + translate(locale, "Not sent");
    if (action.status === "unknown")
      label += " · " + translate(locale, "Outcome unknown");
    if (action.status === "completed" && action.output?.includes('"effect"')) {
      try {
        const effect = JSON.parse(action.output).effect;
        const names: Record<string, [string, string]> = {
          menuOpened: messagePair("Menu opened"),
          selected: messagePair("Selected"),
          valueVerified: messagePair("Value verified"),
          focused: messagePair("Focused"),
          changed: messagePair("Window changed"),
          unchanged: messagePair("Change unconfirmed"),
          unknown: messagePair("Outcome unknown"),
        };
        if (Object.hasOwn(names, effect))
          label += " · " + localizedPair(locale, names[effect]!);
      } catch {
        /* Partial journal row */
      }
    }
  }
  const completed = action.status === "completed";
  const preview = (value: string) => {
    const line = value.trim().replace(/\s+/g, " ");
    return line.length > 100 ? line.slice(0, 100) + "…" : line;
  };
  if (action.tool.startsWith("computer_")) {
    try {
      const {
        app,
        key,
        direction,
        text,
        action: kind,
        x,
        y,
        toX,
        toY,
      } = JSON.parse(action.input);
      if (typeof x === "number" && typeof y === "number") {
        const descriptor = ru
          ? (
              {
                click: ruCopy.CodeActivity.click,
                double: ruCopy.CodeActivity.double,
                right: ruCopy.CodeActivity.right,
                move: ruCopy.CodeActivity.move,
                up: ruCopy.CodeActivity.up,
                down: ruCopy.CodeActivity.down,
                left: ruCopy.CodeActivity.left,
              } as Record<string, string>
            )[kind ?? direction]
          : (kind ?? direction);
        return (
          label +
          " · " +
          (descriptor ? descriptor + " " : "") +
          "(" +
          x +
          ", " +
          y +
          ")" +
          (toX !== undefined ? " → (" + toX + ", " + toY + ")" : "")
        );
      }
      if (action.tool === "computer_request_access")
        return label + " · " + preview(String(app));
      const value = key ?? direction ?? text;
      return typeof value === "string" ? label + " · " + preview(value) : label;
    } catch {
      return label;
    }
  }
  if (action.tool === "mcp_call" || action.tool === "mcp_schema") {
    const method = actionResource(action);
    return method && method !== action.tool
      ? `MCP · ${preview(method)}`
      : label;
  }
  if (action.tool === "execute") {
    const verb = skippedCheck(action)
      ? translate(locale, "Command not run")
      : completed
        ? translate(locale, "Ran command")
        : label;
    return `${verb} · ${preview(actionResource(action))}`;
  }
  if (action.tool === "web_search" || action.tool === "web_read") {
    try {
      const target =
        action.tool === "web_search"
          ? JSON.parse(action.input).query
          : JSON.parse(action.output ?? "").url;
      if (typeof target === "string") return label + " · " + preview(target);
    } catch {}
  }
  if (
    action.tool === "browser_navigate" ||
    action.tool === "browser_tab_open"
  ) {
    try {
      const { url } = JSON.parse(action.input);
      if (typeof url === "string") return `${label} · ${preview(url)}`;
    } catch {}
  }
  if (
    action.tool === "research_readonly" ||
    action.tool === "read_file" ||
    action.tool === "write_file" ||
    action.tool === "edit_file" ||
    action.tool === "transcribe_audio" ||
    action.tool === "publish_file" ||
    action.tool === "workspace_list"
  ) {
    const resource = actionResource(action);
    return resource && resource !== action.tool
      ? `${label} · ${preview(resource)}`
      : label;
  }
  return label;
}
