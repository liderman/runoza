import { FieldLabel, FieldHelp } from "@runoza/ui";
import { AgentActivity, agentInfo, isAgent } from "./AgentActivity.tsx";
import { reviewReason } from "./reviewReason.ts";
import { skippedCheck } from "@runoza/contracts";
import { approvalClient, renewSession } from "./approval-session.ts";
import {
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
  Checkbox,
  TextInput,
  Flex,
  Loader,
  Icon,
  Text,
  Select,
} from "@gravity-ui/uikit";
import type { ChatRun, CodeAction } from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
const labels = {
  ru: {
    title: "Выполнение кода",
    execute: "Команда",
    write_file: "Запись файла",
    edit_file: "Правка файла",
    analyze_image: "Анализ изображения",
    generate_image: "Создание изображения",
    create_mask: "Выделение области изображения",
    edit_image: "Редактирование изображения",
    read_file: "Чтение файла",
    workspace_list: "Список файлов",
    plan_update: "Обновление плана",
    publish_file: "Сохранить файл",
    pending: "Требуется подтверждение",
    approved: "Подтверждено",
    denied: "Отклонено",
    running: "Выполняется",
    completed: "Завершено",
    failed: "Ошибка",
    unknown: "Нет подтверждения результата — автоматического повтора нет",
    cancelled: "Отменено",
    waiting_environment: "Ожидание свободного окружения",
    waiting_approval: "Ожидание подтверждения",
    released: "Работа завершена",
    allow: "Разрешить один раз",
    deny: "Отклонить",
    download: "Скачать файл",
    help: "Действие выполнится в месте, выбранном через «Работать в». Для локального выполнения один раз разрешите работу в выбранной папке.",
    fileHelp:
      "Участники беседы смогут скачать файл. В личной рабочей папке сохраняется ссылка, в проекте — копия.",
    queued: "В очереди",
    read_batch: "Параллельные чтения",
    research_readonly: "Субагент",
    run_subagent: "Субагент",
    run_skill: "Навык",
    send_message: "Сообщение субагенту",
    send_to_parent: "Сообщение родителю",
    wait_for_agent: "Ожидание субагента",
    tools_search: "Поиск инструментов",
    history_read: "Сохранённый результат",
    skills_publish: "Публикация в каталоге организации",
    skills_install: "Установка из каталога",
    skills_search: "Поиск скиллов",
    skills_read: "Чтение скилла",
    skills_resource: "Ресурс скилла",
    skills_copy: "Копирование ресурса скилла",
    mcp_search: "Поиск инструментов MCP",
    mcp_schema: "Схема инструмента MCP",
    mcp_list: "MCP · список инструментов",
    web_search: "Поиск в интернете",
    web_read: "Чтение источника",
    mcp_call: "MCP · вызов инструмента",
    computer_request_access: "Компьютер · запросить доступ к приложению",
    computer_windows: "Компьютер · доступные окна",
    computer_select: "Компьютер · выбрать окно",
    computer_launch: "Компьютер · запустить приложение",
    computer_view: "Компьютер · посмотреть окно",
    computer_focus: "Компьютер · активировать окно",
    computer_find: "Компьютер · найти элемент",
    computer_focus_element: "Компьютер · установить фокус",
    computer_action: "Компьютер · действие с элементом",
    computer_wait: "Компьютер · дождаться текста",
    computer_pointer: "Компьютер · действие мышью",
    computer_wheel: "Компьютер · прокрутить в точке",
    computer_drag: "Компьютер · перетащить",
    computer_type: "Компьютер · ввести текст",
    computer_key: "Компьютер · сочетание клавиш",
    computer_read: "Компьютер · прочитать текст",
    computer_snapshot: "Компьютер · прочитать окно",
    computer_screenshot: "Компьютер · сделать снимок окна",
    computer_click: "Компьютер · нажать",
    computer_fill: "Компьютер · заменить текст",
    computer_press: "Компьютер · нажать клавишу",
    computer_scroll: "Компьютер · прокрутить",
    browser_navigate: "Браузер · открыть страницу",
    browser_snapshot: "Браузер · прочитать страницу",
    browser_wait: "Браузер · дождаться результата",
    browser_press: "Браузер · нажать клавишу",
    browser_scroll: "Браузер · прокрутить страницу",
    browser_drag: "Браузер · перетащить элемент",
    browser_tab_list: "Браузер · список вкладок",
    browser_tab_open: "Браузер · открыть вкладку",
    browser_tab_select: "Браузер · переключить вкладку",
    browser_tab_close: "Браузер · закрыть вкладку",
    browser_history: "Браузер · история вкладки",
    browser_hover: "Браузер · навести курсор",
    browser_select_option: "Браузер · выбрать пункт",
    browser_click: "Браузер · нажать элемент",
    browser_fill: "Браузер · заполнить поле",
    browser_screenshot: "Браузер · сделать снимок",
    owner: "Подтвердить действие может только автор запроса.",
    error: "Не удалось обновить журнал. Попробуйте ещё раз.",
    retry: "Обновить",
    exit: "Код завершения",
    loading: "Загрузка журнала",
  },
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
};
export function codeActionLabel(key: string, locale: "ru" | "en") {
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
  locale: "ru" | "en";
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
          content:
            (locale === "ru" ? "В чате · " : "Chat · ") +
            groupLabel(group, locale),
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
                  (locale === "ru"
                    ? "Во всех чатах папки · "
                    : "All folder chats · ") + groupLabel(group, locale),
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
    (repeated ||
      group?.kind === "site" ||
      (group?.kind === "folder" && group.access === "read"));
  const recommended = siteGroup
    ? "browse-conversation"
    : group && group.kind !== "inspect"
      ? "group-conversation"
      : "conversation";
  const description = siteGroup
    ? groupLabel(
        { kind: "browse", origin: siteGroup.origin, controls: false },
        locale,
      )
    : group && group.kind !== "inspect"
      ? groupLabel(group, locale)
      : pattern?.kind === "command"
        ? pattern.prefix.join(" ") + " …"
        : ru
          ? "Это же действие"
          : "Same action";
  const patternLabel =
    pattern?.kind === "command"
      ? pattern.prefix.join(" ") + " …"
      : pattern?.kind === "file"
        ? pattern.path
        : null;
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
            ? locale === "ru"
              ? "Полный доступ для запуска"
              : "Full access for this run"
            : a.approval_source === "rule"
              ? locale === "ru"
                ? "По сохранённому разрешению"
                : "Approved by a saved permission"
              : a.approval_source === "arbiter"
                ? locale === "ru"
                  ? "Проверено моделью-арбитром"
                  : "Reviewed by the approval model"
                : locale === "ru"
                  ? "Решение пользователя"
                  : "User decision"}
          {a.status === "pending" && a.approval_source === "arbiter"
            ? locale === "ru"
              ? " · требуется ваше подтверждение"
              : " · your approval is required"
            : ""}
        </Text>
      )}
      {a.reviewer_usage && (
        <Text color="secondary" variant="caption-2">
          {locale === "ru" ? "Арбитр" : "Reviewer"}:{" "}
          {a.reviewer_usage.totalTokens}{" "}
          {locale === "ru" ? "токенов" : "tokens"}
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
                            ? ru
                              ? "Снимок выбранного окна Mac сохранится в чате и может быть передан модели"
                              : "The shared Mac window image will be saved in chat and may be sent to the model"
                            : ru
                              ? "Выбранное окно Mac"
                              : "Shared Mac window"
                          : browser
                            ? ru
                              ? "Встроенный браузер · активная вкладка"
                              : "Built-in browser · active tab"
                            : (targetLabel ??
                              (data?.localWorkspace
                                ? locale === "ru"
                                  ? "Выбранная локальная папка"
                                  : "Selected local folder"
                                : locale === "ru"
                                  ? "Сервер Runóza"
                                  : "Runóza server"))}
                      </Text>
                    )}
                  </Flex>
                  {pending.tool === "publish_file" && (
                    <Text color="secondary" variant="caption-2">
                      {t("fileHelp")}
                    </Text>
                  )}
                  {pending.review_state === "completed" &&
                    pending.approval_reason && (
                      <Flex direction="column" gap="spacing-1">
                        <Text variant="subheader-1">
                          {locale === "ru"
                            ? "Почему нужно подтверждение"
                            : "Why approval is needed"}
                        </Text>
                        <Text className="agent-wrap">
                          {reviewReason(pending.review?.reason, locale) ??
                            approvalReason(pending.approval_reason, locale)}
                        </Text>
                        {pending.review && (
                          <Text color="secondary" variant="caption-2">
                            {locale === "ru"
                              ? "Риск · " +
                                {
                                  low: "низкий",
                                  medium: "средний",
                                  high: "высокий",
                                }[pending.review.risk]
                              : "Risk · " + pending.review.risk}
                            {pending.review.stage === 2
                              ? locale === "ru"
                                ? " · резервный арбитр"
                                : " · backup reviewer"
                              : ""}
                          </Text>
                        )}
                      </Flex>
                    )}
                  <Disclosure
                    summary={
                      locale === "ru"
                        ? "Параметры и детали действия"
                        : "Action parameters and details"
                    }
                  >
                    {detail(pending)}
                  </Disclosure>
                  {pending.review_state === "reviewing" &&
                  takeover !== pending.id ? (
                    <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                      <Loader size="s" />
                      <Text>
                        {locale === "ru"
                          ? "Арбитр проверяет действие…"
                          : "The reviewer is checking this action…"}
                      </Text>
                      {data?.canApprove && (
                        <Button onClick={() => setTakeover(pending.id)}>
                          {locale === "ru"
                            ? "Решить самостоятельно"
                            : "Review myself"}
                        </Button>
                      )}
                    </Flex>
                  ) : data?.canApprove ? (
                    <Flex direction="column" gap="spacing-3">
                      {recommend && (
                        <Flex direction="column" gap="spacing-1">
                          {repeated && (
                            <Text color="secondary">
                              {ru
                                ? "Вы уже разрешали похожие действия в этой беседе."
                                : "You have approved similar actions in this chat."}
                            </Text>
                          )}
                          <Flex gap="spacing-2" alignItems="center">
                            <Checkbox
                              disabled={busy}
                              checked={scope === recommended}
                              onUpdate={(on) =>
                                setScope(on ? recommended : "once")
                              }
                              content={
                                description +
                                (ru ? " · в этом чате" : " · this chat") +
                                (scope === "once" && duration === "month"
                                  ? ru
                                    ? " · на 30 дней"
                                    : " · for 30 days"
                                  : "")
                              }
                            />
                            <FieldHelp
                              label={description}
                              help={
                                ru
                                  ? "Отметьте этот вариант и нажмите «Разрешить и запомнить», чтобы сохранить правило в чате на 30 дней. Срок можно изменить в разделе «Другие варианты». Для разового согласия выберите «Только один раз»."
                                  : "Select this option and choose Allow and remember to save the rule in this chat for 30 days. Change the duration under More options. Choose Only once for a single action."
                              }
                            />
                          </Flex>
                          {repeated && scope === "once" && (
                            <Flex gap="spacing-1" wrap="wrap">
                              <Button
                                view="flat"
                                onClick={() => update({ skip: true })}
                              >
                                {ru ? "Не сейчас" : "Not now"}
                              </Button>
                              <Button
                                view="flat"
                                onClick={() => update({ mute: true })}
                              >
                                {ru
                                  ? "Больше не предлагать"
                                  : "Don’t suggest again"}
                              </Button>
                            </Flex>
                          )}
                        </Flex>
                      )}
                      {remember && (
                        <Disclosure
                          key={pending.id}
                          keepMounted={false}
                          summary={ru ? "Другие варианты" : "More options"}
                        >
                          <Flex
                            direction="column"
                            gap="spacing-2"
                            paddingBlockStart="spacing-2"
                          >
                            {canSave && (
                              <>
                                <FieldLabel
                                  label={
                                    ru ? "Область разрешения" : "Approval scope"
                                  }
                                  help={
                                    ru
                                      ? "Разовое согласие относится к текущему действию. Для повторов выберите, какие действия разрешить в этой беседе или в локальной папке. Разрешение на папку может действовать и в других беседах."
                                      : "Only once covers this action. To allow repeats, choose which actions to permit in this chat or local folder. Folder permissions can apply across chats."
                                  }
                                />
                                <Select
                                  aria-label={
                                    locale === "ru"
                                      ? "Область разрешения"
                                      : "Approval scope"
                                  }
                                  disabled={busy}
                                  width="max"
                                  className="agent-approval-scope"
                                  value={[scope]}
                                  options={[
                                    {
                                      value: "once",
                                      content:
                                        locale === "ru"
                                          ? "Только один раз"
                                          : "Only once",
                                    },
                                    ...(!browser
                                      ? [
                                          {
                                            value: "conversation",
                                            content:
                                              locale === "ru"
                                                ? patternLabel
                                                  ? `${patternLabel} · в этой беседе`
                                                  : "Это же действие в беседе"
                                                : patternLabel
                                                  ? `${patternLabel} · this conversation`
                                                  : "Same action in this conversation",
                                          },
                                          ...(data.localWorkspace
                                            ? [
                                                {
                                                  value: "workspace",
                                                  content:
                                                    locale === "ru"
                                                      ? patternLabel
                                                        ? `${patternLabel} · в этой папке`
                                                        : "Это же действие в папке"
                                                      : patternLabel
                                                        ? `${patternLabel} · this folder`
                                                        : "Same action in this folder",
                                                },
                                              ]
                                            : []),
                                        ]
                                      : []),
                                    ...groupOptions,
                                  ]}
                                  onUpdate={(v) => setScope(v[0] ?? "once")}
                                />
                              </>
                            )}

                            {scope !== "once" && (
                              <>
                                <FieldLabel
                                  label={
                                    ru
                                      ? "Срок разрешения"
                                      : "Permission duration"
                                  }
                                  help={
                                    ru
                                      ? "Выберите, когда снова спрашивать согласие. «До отзыва» сохраняет правило, пока вы не удалите его в настройках разрешений."
                                      : "Choose when to ask again. Until revoked keeps the rule until you remove it in permission settings."
                                  }
                                />
                                <Select
                                  width="max"
                                  aria-label={
                                    ru
                                      ? "Срок разрешения"
                                      : "Permission duration"
                                  }
                                  value={[duration]}
                                  disabled={busy}
                                  onUpdate={(v) => update({ duration: v[0] })}
                                  options={["run", "session", "month", "always"]
                                    .map((value, i) => ({
                                      value,
                                      content: (ru
                                        ? [
                                            "До конца запуска",
                                            "До закрытия окна",
                                            "30 дней",
                                            "До отзыва",
                                          ]
                                        : [
                                            "This run",
                                            "Until this window closes",
                                            "30 days",
                                            "Until revoked",
                                          ])[i],
                                    }))
                                    .filter(
                                      (item) =>
                                        approvalClient ||
                                        item.value !== "session",
                                    )}
                                />
                              </>
                            )}
                            <Button
                              view="flat-danger"
                              disabled={busy}
                              onClick={() =>
                                update({ skip: true, block: true })
                              }
                            >
                              {ru
                                ? "Запретить это действие в чате…"
                                : "Block this action in chat…"}
                            </Button>
                          </Flex>
                        </Disclosure>
                      )}
                      <Text variant="caption-2" color="secondary">
                        {computer && suggestion?.navigation
                          ? ru
                            ? "Можно разрешить только навигацию в этом окне до отключения доступа. Ввод, сохранение и отправка сюда не входят."
                            : "Allow navigation only in this window until disconnected. Typing, saving and sending are excluded."
                          : scope === "once"
                            ? locale === "ru"
                              ? "Только это действие с указанными параметрами. Разрешение не сохраняется."
                              : "Only this action with these parameters. No permission is saved."
                            : grouped && selection
                              ? groupHelp(
                                  selection,
                                  locale,
                                  scope === "group-workspace",
                                )
                              : pattern?.kind === "file"
                                ? locale === "ru"
                                  ? "Разрешение запомнит этот файл и тип операции, включая последующие изменения содержимого. Другие файлы не входят в правило. Отозвать можно в настройках аккаунта."
                                  : "Remembers this file and operation, including later content changes. Other files are excluded. Revoke in account settings."
                                : pattern?.kind === "command"
                                  ? locale === "ru"
                                    ? `Разрешает ${patternLabel} с другими аргументами в выбранной области. Shell-цепочки, подстановки и перенаправления не входят в правило. Отозвать можно в настройках аккаунта.`
                                    : `Allows ${patternLabel} with different arguments in this scope. Shell chains, substitutions and redirections are excluded. Revoke in account settings.`
                                  : locale === "ru"
                                    ? "Запоминаются точные параметры действия. Для оценки вариаций shell-команд используйте «Подтверждать за меня». Разрешение можно отозвать в настройках аккаунта."
                                    : "Remembers exact parameters. Use Approve for me to review command variations. Revoke in account settings."}
                      </Text>
                      {scope !== "once" && (
                        <Text variant="caption-2">
                          {(ru ? "Срок · " : "Duration · ") +
                            (ru
                              ? ({
                                  run: "до конца запуска",
                                  session:
                                    "до закрытия окна или потери связи на минуту",
                                  month: "30 дней",
                                  always: "до отзыва",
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
                        summary={ru ? "Объяснить отказ" : "Explain a refusal"}
                      >
                        <FieldLabel
                          label={ru ? "Комментарий" : "Comment"}
                          help={
                            ru
                              ? "Можно оставить пустым. При отказе агент получит до 320 символов пояснения. Подскажите, что сделать вместо этого."
                              : "Optional. If you decline, the agent receives up to 320 characters of feedback. Suggest what to do instead."
                          }
                        />
                        <TextInput
                          controlProps={{
                            "aria-label": ru ? "Комментарий" : "Comment",
                          }}
                          value={current?.feedback ?? ""}
                          onUpdate={(feedback) =>
                            update({ feedback: feedback.slice(0, 320) })
                          }
                          placeholder={
                            ru
                              ? "Почему не выполнять это действие?"
                              : "Why should the agent skip this?"
                          }
                        />
                      </Disclosure>
                      {current?.block ? (
                        <Flex direction="column" gap="spacing-2">
                          <Text>
                            {ru
                              ? "Отклонить и запретить эти точные параметры в беседе до отзыва, включая полный доступ?"
                              : "Deny and block these exact parameters in this chat until revoked, even with full access?"}
                          </Text>
                          <Flex gap="spacing-2">
                            <Button
                              view="outlined-danger"
                              disabled={busy}
                              onClick={() => void decide(pending, false, true)}
                            >
                              {ru ? "Запретить" : "Block"}
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => update({ block: false })}
                            >
                              {ru ? "Назад" : "Back"}
                            </Button>
                          </Flex>
                        </Flex>
                      ) : (
                        <Flex gap="spacing-2" wrap="wrap">
                          <Button
                            view="action"
                            disabled={busy}
                            onClick={() => void decide(pending, true)}
                          >
                            {scope === "once"
                              ? t("allow")
                              : locale === "ru"
                                ? "Разрешить и запомнить"
                                : "Allow and remember"}
                          </Button>
                          {computer && suggestion?.navigation && (
                            <Button
                              disabled={busy}
                              onClick={() =>
                                void decide(pending, true, false, true)
                              }
                            >
                              {ru
                                ? "Навигация до отключения"
                                : "Navigation until disconnected"}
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

export function approvalReason(reason: string, locale: "ru" | "en") {
  const reasons: Record<string, [string, string]> = {
    OUTSIDE_REQUEST: [
      "Действие может выходить за рамки вашего запроса.",
      "This action may go beyond your request.",
    ],
    READ_ONLY_REQUEST: [
      "В запросе есть ограничение на изменения. Проверьте действие.",
      "The request restricts changes. Check this action.",
    ],
    EXPLICIT_BLOCK: ["Запрещено вашим правилом", "Blocked by your rule"],
    PRIVATE_TRANSFER: [
      "Данные могут содержать секреты.",
      "The payload may contain secrets.",
    ],
    TRUSTED_CAPABILITY: [
      "Разрешено настройками доверия",
      "Allowed by trust settings",
    ],
    DESTRUCTIVE_COMMAND: [
      "Команда может удалить данные, изменить права или затронуть внешнюю систему.",
      "This command may remove data, change permissions or affect an external system.",
    ],
    PROTECTED_PATH: [
      "Изменяется защищённый файл проекта.",
      "This changes a protected project file.",
    ],
    EXTERNAL_EFFECT: [
      "Метод может изменить внешние данные или раскрыть секреты.",
      "This method could change external data or expose secrets.",
    ],
    UNTRUSTED_INSTRUCTIONS: [
      "В полученных данных есть посторонние инструкции. Проверьте действие перед запуском.",
      "Retrieved data contains untrusted instructions. Review the action before running it.",
    ],
    LOCAL_CONSENT_REQUEST: [
      "Запрос отправлен на Mac. Доступ выдаётся только в системном диалоге.",
      "Request sent to the Mac. Access requires local confirmation.",
    ],
    SHARED_WINDOW: [
      "Разрешено при выборе окна",
      "Allowed when sharing this window",
    ],
    FULL_ACCESS_RUN: [
      "Разрешено явно выбранным режимом для этого запуска",
      "Allowed by the mode explicitly selected for this run",
    ],
    POLICY_REQUIRES_HUMAN: [
      "Действие вне настроенной области автоматического подтверждения",
      "This action is outside the automatic approval scope",
    ],
    ARBITER_ALLOWED: [
      "Арбитр разрешил точное действие",
      "The reviewer approved this exact action",
    ],
    ARBITER_DENIED: [
      "Арбитр не подтвердил безопасность; требуется ваше решение",
      "The reviewer did not approve safety; your decision is required",
    ],
    ARBITER_TIMEOUT: [
      "Арбитр не ответил вовремя; решите самостоятельно",
      "The reviewer timed out; please decide",
    ],
    ARBITER_INVALID_RESPONSE: [
      "Ответ арбитра не прошёл проверку; решите самостоятельно",
      "Invalid reviewer response; please decide",
    ],
    ARBITER_UNCERTAIN: [
      "Арбитру недостаточно информации; нужно ваше решение",
      "The reviewer needs a human decision",
    ],
    ARBITER_OUTPUT_BUDGET: [
      "Лимит ответа арбитра меньше бюджета рассуждений модели; увеличьте его в настройках",
      "The reviewer output limit is below the model thinking budget; increase it in Settings",
    ],
    ARBITER_FAILED: [
      "Арбитр не ответил корректно за отведённое время; нужно ваше решение",
      "Review failed or timed out; your decision is required",
    ],
    ARBITER_UNAVAILABLE: [
      "Модель арбитра недоступна",
      "The review model is unavailable",
    ],
    ARBITER_BUDGET: [
      "Исчерпан бюджет проверок этого запуска",
      "The review budget for this run is exhausted",
    ],
    POLICY_CHANGED: [
      "Политика изменилась во время проверки",
      "The policy changed during review",
    ],
    RULE_REVOKED: [
      "Сохранённое разрешение отозвано",
      "The saved permission was revoked",
    ],
    RELATED_SCOPE_MATCH: [
      "Действие входит в сохранённую область разрешения",
      "Matched a saved permission rule",
    ],
    EXACT_SCOPE_MATCH: [
      "Совпало точное действие и область сохранённого разрешения",
      "Matched an exact saved action and scope",
    ],
    USER_APPROVED: ["Разрешено пользователем", "Approved by the user"],
    USER_DENIED: ["Отклонено пользователем", "Declined by the user"],
    RUN_CANCELLED: ["Запуск остановлен", "The run was cancelled"],
  };
  return (
    reasons[reason]?.[locale === "ru" ? 0 : 1] ??
    (locale === "ru" ? "Требуется ваше решение" : "Your decision is required")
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
export function codeActionTitle(action: CodeAction, locale: "ru" | "en") {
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
function actionTitle(action: CodeAction, locale: "ru" | "en") {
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
      label += " · " + (ru ? "Проверяю результат" : "Checking result");
    if (
      action.status === "failed" &&
      /^COMPUTER_(?:STALE_SNAPSHOT|FOCUS_REQUIRED|USER_SWITCH)/.test(
        action.output ?? "",
      )
    )
      label += " · " + (ru ? "Не отправлено" : "Not sent");
    if (action.status === "unknown")
      label += " · " + (ru ? "Результат неизвестен" : "Outcome unknown");
    if (action.status === "completed" && action.output?.includes('"effect"')) {
      try {
        const effect = JSON.parse(action.output).effect;
        const names: Record<string, [string, string]> = {
          menuOpened: ["Меню открыто", "Menu opened"],
          selected: ["Выбрано", "Selected"],
          valueVerified: ["Значение проверено", "Value verified"],
          focused: ["Фокус установлен", "Focused"],
          changed: ["Окно изменилось", "Window changed"],
          unchanged: ["Изменение не подтверждено", "Change unconfirmed"],
          unknown: ["Результат неизвестен", "Outcome unknown"],
        };
        if (Object.hasOwn(names, effect))
          label += " · " + names[effect]![ru ? 0 : 1];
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
                click: "клик",
                double: "двойной клик",
                right: "правый клик",
                move: "наведение",
                up: "вверх",
                down: "вниз",
                left: "влево",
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
      ? ru
        ? "Команда не запущена"
        : "Command not run"
      : completed
        ? ru
          ? "Выполнена команда"
          : "Ran command"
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
