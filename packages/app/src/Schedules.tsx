import { messagePair } from "@runoza/ui/language";
import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { ComposerModeMenu } from "./ComposerModeMenu.tsx";
import { WorkComposerSteps } from "./WorkComposer.tsx";
import { scheduleConfigSchema } from "@runoza/contracts";
import { useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExtensionPicker } from "./ExtensionPicker.tsx";
import { useEffect, useState, useRef } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Dialog,
  Disclosure,
  Flex,
  Label,
  Select,
  Text,
  TextArea,
  TextInput,
  Checkbox,
} from "@gravity-ui/uikit";
import {
  NumericField,
  Field,
  FieldHelp,
  FieldLabel,
  LoadingPanel,
} from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import type {
  Conversation,
  ModelChoice,
  ProjectView,
  ScheduleConfig,
  ScheduleView,
  ScheduleRunView,
} from "@runoza/contracts";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";
import { chatText } from "./chat-locales.ts";
export function Schedules({
  api,
  locale,
  chats,
  projects = [],
  onOpenChat,
}: {
  api: IdentityClient;
  locale: Language;
  chats: Conversation[];
  projects?: ProjectView[];
  onOpenChat: (id: string) => void;
}) {
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b)),
    guard = useNavigationGuard();
  const [step, setStep] = useState(0);
  const [confirmFullAccess, setConfirmFullAccess] = useState(false);
  const permissionOptions = useQuery({
    queryKey: ["permissions", "options"],
    queryFn: ({ signal }) =>
      api.request<{ arbiterEnabled: boolean }>(
        "/permissions/options",
        "GET",
        undefined,
        { signal },
      ),
  });
  const [error, setError] = useState(""),
    [listUnavailable, setListUnavailable] = useState(false),
    [historyUnavailable, setHistoryUnavailable] = useState(false),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);
  type TaskDraft = { id?: string; name: string; config: ScheduleConfig };
  const [defaults, setDefaults] = useState<{
    draft: TaskDraft | null;
    runLimit: string;
    waitLimit: string;
  }>({
    draft: null,
    runLimit: "",
    waitLimit: "60",
  });
  const form = useForm({ defaultValues: defaults });
  const draft = useStore(form.store, (state) => state.values.draft);
  const atBaseline = useStore(form.store, (state) => state.isDefaultValue);
  const runLimit = useStore(form.store, (state) => state.values.runLimit);
  const waitLimit = useStore(form.store, (state) => state.values.waitLimit);
  const setDraft = (
    value:
      | TaskDraft
      | null
      | ((previous: TaskDraft | null) => TaskDraft | null),
  ) => form.setFieldValue("draft", value);
  const [preview, setPreview] = useState<string | null>(null),
    [previewError, setPreviewError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null),
    [confirm, setConfirm] = useState<{
      task: ScheduleView;
      run: ScheduleRunView;
    } | null>(null);
  const describe = (code: string | null) => {
    const labels: Record<string, [string, string]> = {
      SCHEDULES_DISABLED: messagePair(
        "Tasks are disabled by the administrator.",
      ),
      SCHEDULE_ACTIVE: messagePair("This task already has an active run."),
      SCHEDULE_INVALID: messagePair("Check the task parameters and timezone."),
      WORKSPACE_CHANGED: messagePair(
        "The conversation workspace changed. In Place, switch to another chat and back. Check the execution location and save the task.",
      ),
      DEVICE_OFFLINE: messagePair(
        "Device offline. Open the desktop app on the computer with the selected folder.",
      ),
      DEVICE_REVOKED: messagePair("Device access was revoked."),
      ACCESS_REVOKED: messagePair("Owner access was revoked."),
      SCHEDULE_RUN_LIMIT: messagePair(
        "The configured run limit has been reached. Raise or remove it.",
      ),
      SCHEDULE_STOPPED_AFTER_FAILURE: messagePair(
        "The schedule stopped after a failure.",
      ),
      ARBITER_UNAVAILABLE: messagePair(
        "The reviewer is unavailable or disabled. Change the approval mode.",
      ),
      WAIT_EXPIRED: messagePair("The waiting period expired."),
      MISFIRE: messagePair("Skipped after server downtime."),
      SCHEDULE_BUSY: messagePair("The previous run is still active."),
      COALESCED: messagePair("A pending run already exists."),
      SCHEDULE_PAUSED: messagePair("Schedule paused."),
      SCHEDULE_CHANGED: messagePair("Task settings changed."),
      RESULT_REMOVED: messagePair("The result conversation was removed."),
      DISPATCH_FAILED: messagePair("Could not prepare the run."),
      SCHEDULE_LIMIT: messagePair("Up to 100 tasks per user."),
    };
    if (!code) return "";
    const text = labels[code];
    return text ? s(...text) : chatText(locale)(code as never);
  };
  const queryClient = useQueryClient();
  const listKey = ["schedules"] as const;
  const listFn = async ({ signal }: { signal: AbortSignal }) =>
    (
      await api.request<{ schedules: ScheduleView[] }>(
        "/schedules",
        "GET",
        undefined,
        { signal },
      )
    ).schedules;
  const taskQuery = useQuery({
    queryKey: listKey,
    queryFn: listFn,
    refetchInterval: 5000,
  });
  const modelQuery = useQuery({
    queryKey: ["models"],
    queryFn: async ({ signal }) =>
      (
        await api.request<{ models: ModelChoice[] }>(
          "/models",
          "GET",
          undefined,
          { signal },
        )
      ).models,
  });
  const historyQuery = useQuery({
    queryKey: ["schedules", selected, "runs"],
    enabled: !!selected,
    queryFn: async ({ signal }) =>
      (
        await api.request<{ runs: ScheduleRunView[] }>(
          "/schedules/" + selected + "/runs",
          "GET",
          undefined,
          { signal },
        )
      ).runs,
    refetchInterval: 3000,
  });
  const tasks = taskQuery.data ?? [];
  const models = modelQuery.data ?? [];
  const runs = historyQuery.data ?? [];
  const loaded = !taskQuery.isPending;
  useEffect(() => setListUnavailable(taskQuery.isError), [taskQuery.isError]);
  useEffect(
    () => setHistoryUnavailable(historyQuery.isError),
    [historyQuery.isError, selected],
  );
  const load = async () => {
    await queryClient.invalidateQueries({
      queryKey: listKey,
      refetchType: "none",
    });
    await queryClient.fetchQuery({ queryKey: listKey, queryFn: listFn });
    if (selected)
      await queryClient.invalidateQueries({
        queryKey: ["schedules", selected, "runs"],
      });
  };
  useEffect(() => {
    setPreview(null);
    setPreviewError(false);
    if (!draft) return;
    let alive = true;
    const timer = setTimeout(() => {
      void api
        .request<{ next: string | null }>("/schedules/preview", "POST", {
          config: draft.config,
        })
        .then((v) => {
          if (alive) setPreview(v.next);
        })
        .catch(() => {
          if (alive) setPreviewError(true);
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [draft?.config]);
  useDirtyGuard(Boolean(draft && !atBaseline), () => setDraft(null));
  const close = () => guard.navigate(() => setDraft(null));
  const act = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      setError(describe((e as { code?: string }).code ?? "REQUEST_FAILED"));
    } finally {
      setBusy(false);
    }
  };
  const edit = (task?: ScheduleView) => {
    const value: TaskDraft = task
      ? { id: task.id, name: task.name, config: { ...task.config } }
      : {
          name: "",
          config: {
            conversationId: null,
            projectId: null,
            providerId: models[0]?.providerId ?? "",
            model: models[0]?.id ?? "",
            prompt: "",
            mode: "chat" as const,
            desktopWorkspaceId: null,
            cadence: "manual" as const,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            hour: 9,
            minute: 0,
            weekday: 1,
            misfire: "once" as const,
            concurrency: "wait" as const,
            offline: "wait" as const,
            waitMinutes: 60,
          },
        };
    value.config = {
      ...value.config,
      maxRuns: value.config.maxRuns ?? null,
      stopOnFailure: value.config.stopOnFailure ?? false,
      notifyOnCompletion: value.config.notifyOnCompletion ?? true,
      approvalMode: value.config.approvalMode ?? "ask",
    };
    const values = {
      draft: value,
      runLimit: String(value.config.maxRuns ?? ""),
      waitLimit: String(value.config.waitMinutes),
    };
    setDefaults(values);
    form.reset(values);
    setStep(0);
    setError("");
  };
  const update = (patch: Partial<ScheduleConfig>) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            config: {
              ...d.config,
              ...patch,
              ...(patch.mode === "chat"
                ? { mcpConnectionIds: [], approvalMode: "ask" as const }
                : {}),
            },
          }
        : d,
    );
  const targetKey =
    draft?.config.conversationId ??
    (draft?.config.projectId
      ? "project:" + draft.config.projectId
      : "personal");
  const targetChat = chats.find(
    (chat) => chat.id === draft?.config.conversationId,
  );
  const targetOptions = [
    {
      value: "personal",
      content: translate(locale, "New chat outside a project"),
    },
    ...projects
      .filter((project) => project.role !== "viewer")
      .map((project) => ({
        value: "project:" + project.id,
        content: translate(locale, "New chat · ") + project.name,
      })),
    ...chats
      .filter(
        (chat) =>
          chat.accessRole !== "viewer" &&
          !projects.some(
            (project) =>
              project.id === chat.project_id && project.role === "viewer",
          ),
      )
      .map((chat) => ({ value: chat.id, content: chat.title })),
  ];
  const date = (v: string | null, zone?: string) =>
    v
      ? new Intl.DateTimeFormat(locale, {
          dateStyle: "medium",
          timeStyle: "short",
          ...(zone ? { timeZone: zone } : {}),
        }).format(new Date(v))
      : translate(locale, "Not scheduled");
  const recurrence = (c: ScheduleConfig) => {
    if (c.cadence === "manual") return translate(locale, "Manual only");
    if (c.cadence === "hourly")
      return `${translate(locale, "Every hour, minute")} ${String(c.minute).padStart(2, "0")} · ${c.timezone}`;
    const day =
      c.cadence === "daily"
        ? translate(locale, "Daily")
        : new Intl.DateTimeFormat(locale, {
            weekday: "long",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(2026, 10, 8 + c.weekday)));
    return `${day} · ${String(c.hour).padStart(2, "0")}:${String(c.minute).padStart(2, "0")} · ${c.timezone}`;
  };
  const status = (r: ScheduleRunView) =>
    r.status === "dispatched" && r.code_state === "waiting_approval"
      ? translate(locale, "Awaiting approval")
      : {
          pending: s(ruCopy.Schedules.Pending, "Pending"),
          dispatched:
            r.chat_status === "queued"
              ? translate(locale, "Queued")
              : translate(locale, "Running"),
          completed: translate(locale, "Completed"),
          failed: translate(locale, "Failed"),
          cancelled: translate(locale, "Cancelled"),
          skipped: translate(locale, "Skipped"),
        }[r.status];
  const task = tasks.find((t) => t.id === selected);
  useEffect(() => {
    if (selected)
      void api
        .request("/schedules/" + selected + "/seen", "POST")
        .then(() => load())
        .catch(() => {});
  }, [selected]);
  const label = (title: string, content: React.ReactNode, help: string) => (
    <Flex direction="column" gap="spacing-2">
      <FieldLabel label={title} help={help} />
      {content}
    </Flex>
  );
  const valid =
    draft?.name.trim() &&
    draft.config.prompt.trim() &&
    draft.config.model &&
    draft.config.waitMinutes >= 1 &&
    draft.config.waitMinutes <= 1440 &&
    !previewError &&
    scheduleConfigSchema.safeParse(draft.config).success;
  return (
    <Flex direction="column" gap="spacing-5">
      <Flex
        gap="spacing-4"
        alignItems="center"
        justifyContent="space-between"
        wrap="wrap"
      >
        <Flex direction="column" gap="spacing-2">
          <Text as="h1" variant="header-2">
            {translate(locale, "Tasks")}
          </Text>
          <Text color="secondary">
            {translate(
              locale,
              "Run requests in the background, manually or on a schedule.",
            )}
          </Text>
        </Flex>
        <Button view="action" onClick={() => edit()} disabled={!models.length}>
          {translate(locale, "Create task")}
        </Button>
      </Flex>
      {modelQuery.isSuccess && !models.length && (
        <Text color="secondary">
          {translate(
            locale,
            "To create a task, you need an available model. Ask an administrator to enable one under Models.",
          )}
        </Text>
      )}
      {(listUnavailable || (selected && historyUnavailable)) && !draft && (
        <Alert
          theme="warning"
          message={translate(locale, "Connection interrupted. Retrying…")}
          onClose={() => {
            setListUnavailable(false);
            setHistoryUnavailable(false);
          }}
        />
      )}
      {error && !draft && (
        <Alert theme="danger" message={error} onClose={() => setError("")} />
      )}
      {!models.length ? (
        <Text color="secondary">
          {translate(locale, "A task needs an enabled model.")}
        </Text>
      ) : null}
      {task ? (
        <>
          <Flex gap="spacing-3" alignItems="center" wrap="wrap">
            <Button onClick={() => setSelected(null)}>
              {translate(locale, "All tasks")}
            </Button>
            <Text variant="header-1">{task.name}</Text>
            <Button onClick={() => edit(task)}>
              {s(ruCopy.Schedules.Edit, "Edit")}
            </Button>
            <Button
              disabled={busy || task.active_count > 0}
              onClick={() =>
                void act(async () => {
                  await api.request(
                    "/schedules/" + task.id + "/run",
                    "POST",
                    {},
                  );
                })
              }
            >
              {translate(locale, "Run now")}
            </Button>
          </Flex>
          <Text color="secondary">
            {recurrence(task.config)} ·{" "}
            {translate(locale, "Next run: ") +
              date(task.next_run_at, task.config.timezone)}
          </Text>
          <Text color="secondary">
            {translate(
              locale,
              "Actions use the selected approval mode. The run continues after closing this screen.",
            )}
          </Text>
          {!runs.length && (
            <Text color="secondary">{translate(locale, "No runs yet.")}</Text>
          )}
          {runs.map((r) => {
            const result = r.conversation_id ?? r.config.conversationId;
            return (
              <Card key={r.id}>
                <Box padding="spacing-4">
                  <Flex gap="spacing-3" direction="column">
                    <Flex
                      justifyContent="space-between"
                      alignItems="center"
                      gap="spacing-3"
                      wrap="wrap"
                    >
                      <Flex gap="spacing-3" alignItems="center" wrap="wrap">
                        <Label
                          theme={
                            r.status === "failed"
                              ? "danger"
                              : r.status === "completed"
                                ? "success"
                                : r.status === "pending" ||
                                    r.status === "dispatched"
                                  ? "info"
                                  : "normal"
                          }
                        >
                          {status(r)}
                        </Label>
                        <Text>
                          {date(r.scheduled_at, task.config.timezone)}
                        </Text>
                        <Text color="secondary">
                          {r.source === "schedule"
                            ? translate(locale, "Scheduled")
                            : r.source === "retry"
                              ? translate(locale, "Manual retry")
                              : translate(locale, "Manual")}
                        </Text>
                      </Flex>
                      <Flex gap="spacing-2" wrap="wrap">
                        {r.chat_run_id && result && (
                          <Button onClick={() => onOpenChat(result)}>
                            {translate(locale, "Open conversation")}
                          </Button>
                        )}
                        {["pending", "dispatched"].includes(r.status) ? (
                          <Button
                            disabled={busy}
                            onClick={() =>
                              void act(async () => {
                                await api.request(
                                  "/schedules/" +
                                    task.id +
                                    "/runs/" +
                                    r.id +
                                    "/cancel",
                                  "POST",
                                );
                              })
                            }
                          >
                            {translate(locale, "Stop")}
                          </Button>
                        ) : ["failed", "cancelled", "skipped"].includes(
                            r.status,
                          ) ? (
                          <Button
                            disabled={busy || task.active_count > 0}
                            onClick={() => setConfirm({ task, run: r })}
                          >
                            {translate(locale, "Retry")}
                          </Button>
                        ) : null}
                      </Flex>
                    </Flex>
                    {r.error_code && (
                      <Text
                        color={r.status === "failed" ? "danger" : "secondary"}
                      >
                        {describe(r.error_code)}
                      </Text>
                    )}
                  </Flex>
                </Box>
              </Card>
            );
          })}
        </>
      ) : (
        <>
          <Flex alignItems="center" gap="spacing-2">
            <TextInput
              controlProps={{
                "aria-label": translate(locale, "Search tasks"),
              }}
              placeholder={translate(locale, "Search tasks…")}
              value={query}
              onUpdate={setQuery}
            />
            <FieldHelp
              label={translate(locale, "Search tasks")}
              help={translate(
                locale,
                "Enter part of a task name. Clear the box to see all your tasks.",
              )}
            />
          </Flex>
          {!loaded ? (
            <LoadingPanel label={translate(locale, "Loading tasks")} />
          ) : !tasks.length ? (
            <Card>
              <Box padding="spacing-5">
                <Flex direction="column" gap="spacing-3">
                  <Text variant="subheader-2">
                    {translate(locale, "Your recurring tasks")}
                  </Text>
                  <Text color="secondary">
                    {translate(
                      locale,
                      "For example: a morning summary, project check, or report. Results are saved in the selected conversation.",
                    )}
                  </Text>
                </Flex>
              </Box>
            </Card>
          ) : null}
          {tasks
            .filter((t) =>
              t.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
            )
            .map((t) => (
              <Card key={t.id}>
                <Box padding="spacing-4">
                  <Flex
                    justifyContent="space-between"
                    alignItems="center"
                    gap="spacing-4"
                    wrap="wrap"
                  >
                    <Flex direction="column" gap="spacing-2" minWidth="0">
                      <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                        <Button view="flat" onClick={() => setSelected(t.id)}>
                          {t.name}
                        </Button>
                        <Label
                          theme={
                            t.active_count
                              ? "info"
                              : t.enabled
                                ? "success"
                                : "normal"
                          }
                        >
                          {t.active_count
                            ? translate(locale, "Active: ") + t.active_count
                            : t.enabled
                              ? translate(locale, "Enabled")
                              : translate(locale, "Paused")}
                        </Label>
                      </Flex>
                      <Text color="secondary">{recurrence(t.config)}</Text>
                      {Boolean(t.unread_count) && (
                        <Label theme="info">
                          {translate(locale, "New results: ") + t.unread_count}
                        </Label>
                      )}
                      {t.config.maxRuns && (
                        <Text color="secondary">
                          {translate(locale, "Runs: ") +
                            (t.run_count ?? 0) +
                            " / " +
                            t.config.maxRuns}
                        </Text>
                      )}
                      <Text color="secondary">
                        {translate(locale, "Next run: ") +
                          date(t.next_run_at, t.config.timezone)}
                      </Text>
                    </Flex>
                    <Flex gap="spacing-2" wrap="wrap">
                      <Button
                        disabled={busy || t.active_count > 0}
                        onClick={() =>
                          void act(async () => {
                            await api.request(
                              "/schedules/" + t.id + "/run",
                              "POST",
                              {},
                            );
                            setSelected(t.id);
                          })
                        }
                      >
                        {translate(locale, "Run")}
                      </Button>
                      <Button onClick={() => setSelected(t.id)}>
                        {translate(locale, "History")}
                      </Button>
                      <Button onClick={() => edit(t)}>
                        {s(ruCopy.Schedules.Edit, "Edit")}
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await api.request(
                              "/schedules/" + t.id + "/enabled",
                              "POST",
                              { enabled: !t.enabled },
                            );
                          })
                        }
                      >
                        {t.enabled
                          ? translate(locale, "Pause")
                          : translate(locale, "Resume")}
                      </Button>
                    </Flex>
                  </Flex>
                </Box>
              </Card>
            ))}
          {tasks.length > 0 &&
            !tasks.some((t) =>
              t.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
            ) && (
              <Text color="secondary">
                {translate(locale, "No matching tasks.")}
              </Text>
            )}
        </>
      )}
      <Dialog
        initialFocus={nameInput}
        open={Boolean(draft)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        maxWidth="m"
        fullWidth
        contentOverflow="auto"
      >
        <Dialog.Header
          caption={
            draft?.id
              ? translate(locale, "Edit task")
              : translate(locale, "New task")
          }
        />
        <Dialog.Body>
          {draft && (
            <Flex direction="column" gap="spacing-4">
              {error && (
                <Alert
                  theme="danger"
                  message={error}
                  onClose={() => setError("")}
                />
              )}
              <WorkComposerSteps
                value={step}
                onChange={setStep}
                locale={locale}
              />
              {step === 0 && (
                <>
                  <Field
                    label={s(ruCopy.Schedules.Name, "Name")}
                    inputRef={nameInput}
                    maxLength={100}
                    help={translate(
                      locale,
                      "Use up to 100 characters. This searchable task name also becomes the title of each new result conversation.",
                    )}
                    value={draft.name}
                    onChange={(name) => setDraft({ ...draft, name })}
                    required
                  />
                  {label(
                    translate(locale, "What to do"),
                    <TextArea
                      controlProps={{
                        maxLength: 32000,
                        "aria-label": translate(locale, "Task instructions"),
                      }}
                      value={draft.config.prompt}
                      onUpdate={(prompt) => update({ prompt })}
                      rows={4}
                    />,
                    translate(
                      locale,
                      "Describe the task, sources and expected result in up to 32,000 characters. Each run sends this prompt with the selected chat and project context.",
                    ),
                  )}
                  {label(
                    translate(locale, "Model"),
                    <Select
                      aria-label={translate(locale, "Task model")}
                      filterable
                      value={[
                        JSON.stringify([
                          draft.config.providerId,
                          draft.config.model,
                        ]),
                      ]}
                      options={models.map((m) => ({
                        value: JSON.stringify([m.providerId, m.id]),
                        content: (m.name ?? m.id) + " · " + m.providerName,
                      }))}
                      onUpdate={(v) => {
                        if (v[0]) {
                          const [providerId, model] = JSON.parse(v[0]);
                          update({ providerId, model });
                        }
                      }}
                    />,
                    translate(
                      locale,
                      "Choose the model and provider for each run. If the model is disabled, edit the task to select another one.",
                    ),
                  )}
                  {label(
                    translate(locale, "Tools"),
                    <Select
                      aria-label={translate(locale, "Task tools")}
                      value={[draft.config.mode]}
                      options={[
                        {
                          value: "chat",
                          content: translate(locale, "No workspace commands"),
                          disabled: Boolean(draft.config.desktopWorkspaceId),
                        },
                        {
                          value: "code",
                          content: draft.config.desktopWorkspaceId
                            ? translate(
                                locale,
                                "Commands on the selected device",
                              )
                            : translate(
                                locale,
                                "Commands on the Runóza server",
                              ),
                        },
                      ]}
                      onUpdate={(v) =>
                        update({ mode: v[0] as "chat" | "code" })
                      }
                    />,
                    translate(
                      locale,
                      "Commands are off by default. HTTP MCP connections remain available. Turning commands off resets approval to Ask me. Local folders require commands.",
                    ),
                  )}
                  <ExtensionPicker
                    api={api}
                    locale={locale}
                    projectId={
                      draft.config.projectId ?? targetChat?.project_id ?? ""
                    }
                    conversationId={draft.config.conversationId ?? null}
                    disabled={busy}
                    workspace={draft.config.mode === "code"}
                  />
                </>
              )}
              {step === 1 && (
                <>
                  {label(
                    translate(locale, "Result conversation"),
                    <Select
                      aria-label={translate(locale, "Result conversation")}
                      filterable
                      value={[targetKey]}
                      options={targetOptions}
                      onUpdate={([value]) => {
                        if (!value) return;
                        const chat = chats.find((item) => item.id === value);
                        update({
                          conversationId: chat?.id ?? null,
                          projectId: value.startsWith("project:")
                            ? value.slice(8)
                            : null,
                          desktopWorkspaceId:
                            chat?.desktop_workspace_id ?? null,
                          ...(chat?.desktop_workspace_id
                            ? { mode: "code" }
                            : {}),
                        });
                      }}
                    />,
                    draft.config.conversationId
                      ? translate(
                          locale,
                          "Runs continue this chat with its history. Selecting a chat with a local folder enables commands on that device.",
                        )
                      : translate(
                          locale,
                          "Each run creates a separate chat. Choose an existing chat to reuse its history or work in a local folder.",
                        ),
                  )}

                  <Card view="outlined">
                    <Box padding="spacing-4">
                      <Flex direction="column" gap="spacing-2">
                        <Text variant="subheader-2">
                          {translate(locale, "Work in")}
                        </Text>
                        <Text>
                          {draft.config.mode === "chat"
                            ? translate(locale, "No workspace commands")
                            : draft.config.desktopWorkspaceId
                              ? (chats.find(
                                  (c) => c.id === draft.config.conversationId,
                                )?.desktop_workspace_name ??
                                translate(locale, "Selected local folder"))
                              : translate(
                                  locale,
                                  "Runóza server · conversation workspace",
                                )}
                        </Text>
                        <Text color="secondary">
                          {draft.config.conversationId
                            ? translate(
                                locale,
                                "To change folders or devices, update Work in the chat, then reselect the chat and save the task.",
                              )
                            : translate(
                                locale,
                                "Each new chat has its own server workspace.",
                              )}
                        </Text>
                      </Flex>
                    </Box>
                  </Card>
                  {draft.config.mode === "code" &&
                    label(
                      translate(locale, "Action approval"),
                      <ComposerModeMenu
                        context="task"
                        locale={locale}
                        approval={draft.config.approvalMode ?? "ask"}
                        disabled={busy}
                        arbiterEnabled={Boolean(
                          permissionOptions.data?.arbiterEnabled,
                        )}
                        onApproval={(approvalMode) => {
                          if (
                            approvalMode === "full" &&
                            draft.config.approvalMode !== "full"
                          ) {
                            setConfirmFullAccess(true);
                          } else {
                            update({ approvalMode });
                          }
                        }}
                      />,
                      translate(
                        locale,
                        "This applies to every run independently of the chat mode. If a decision is needed, the task waits for your response in the chat.",
                      ),
                    )}
                  <Flex alignItems="center" gap="spacing-2">
                    <Checkbox
                      checked={draft.config.notifyOnCompletion !== false}
                      onUpdate={(notifyOnCompletion) =>
                        update({ notifyOnCompletion })
                      }
                      content={translate(locale, "Mark new results in Runóza")}
                    />
                    <FieldHelp
                      label={translate(locale, "Mark new results in Runóza")}
                      help={translate(
                        locale,
                        "The task list marks new successes and failures for you until you open the history. Turning this off keeps your history.",
                      )}
                    />
                  </Flex>
                </>
              )}
              {step === 2 && (
                <>
                  <Flex alignItems="center" gap="spacing-2">
                    <Text variant="subheader-2">
                      {translate(locale, "When to run")}
                    </Text>
                    <FieldHelp
                      label={translate(locale, "Frequency")}
                      help={translate(
                        locale,
                        "Tasks start manually by default. Choose a frequency for automatic runs and check the next run time.",
                      )}
                    />
                  </Flex>
                  <Select
                    aria-label={translate(locale, "Frequency")}
                    value={[draft.config.cadence]}
                    options={[
                      {
                        value: "manual",
                        content: translate(locale, "Manual only"),
                      },
                      { value: "hourly", content: translate(locale, "Hourly") },
                      {
                        value: "daily",
                        content: s(ruCopy.Schedules.Daily, "Daily"),
                      },
                      {
                        value: "weekly",
                        content: translate(locale, "Weekly"),
                      },
                    ]}
                    onUpdate={(v) =>
                      update({ cadence: v[0] as ScheduleConfig["cadence"] })
                    }
                  />
                  {draft.config.cadence !== "manual" && (
                    <>
                      {label(
                        translate(locale, "Timezone"),
                        <Select
                          aria-label={translate(locale, "Timezone")}
                          filterable
                          value={[draft.config.timezone]}
                          options={[
                            ...new Set([
                              "UTC",
                              draft.config.timezone,
                              ...Intl.supportedValuesOf("timeZone"),
                            ]),
                          ].map((value) => ({ value, content: value }))}
                          onUpdate={(v) => update({ timezone: v[0]! })}
                        />,
                        translate(
                          locale,
                          "Defaults to your device’s time zone. The schedule keeps that zone when you travel or change language. Choose another city or UTC if needed.",
                        ),
                      )}
                      <Flex gap="spacing-3" alignItems="end" wrap="wrap">
                        {draft.config.cadence === "weekly" &&
                          label(
                            translate(locale, "Weekday"),
                            <Select
                              aria-label={translate(locale, "Weekday")}
                              value={[String(draft.config.weekday)]}
                              options={[1, 2, 3, 4, 5, 6, 0].map((n) => ({
                                value: String(n),
                                content: new Intl.DateTimeFormat(locale, {
                                  weekday: "long",
                                  timeZone: "UTC",
                                }).format(new Date(Date.UTC(2026, 10, 8 + n))),
                              }))}
                              onUpdate={(v) =>
                                update({ weekday: Number(v[0]) })
                              }
                            />,
                            translate(
                              locale,
                              "Runs once a week on this day in the selected time zone.",
                            ),
                          )}
                        {draft.config.cadence !== "hourly" &&
                          label(
                            translate(locale, "Hour"),
                            <Select
                              aria-label={translate(locale, "Hour")}
                              value={[String(draft.config.hour)]}
                              options={Array.from({ length: 24 }, (_, n) => ({
                                value: String(n),
                                content: String(n).padStart(2, "0"),
                              }))}
                              onUpdate={(v) => update({ hour: Number(v[0]) })}
                            />,
                            translate(
                              locale,
                              "Select 00–23 in the chosen time zone. For example, choose 19 for 7 pm.",
                            ),
                          )}
                        {label(
                          translate(locale, "Minute"),
                          <Select
                            aria-label={translate(locale, "Minute")}
                            value={[String(draft.config.minute)]}
                            options={Array.from({ length: 60 }, (_, n) => ({
                              value: String(n),
                              content: String(n).padStart(2, "0"),
                            }))}
                            onUpdate={(v) => update({ minute: Number(v[0]) })}
                          />,
                          translate(
                            locale,
                            "Start minute from 00 to 59. An hourly task set to 15 runs at 09:15, 10:15 and so on.",
                          ),
                        )}
                      </Flex>
                      <Text color={previewError ? "danger" : "secondary"}>
                        {previewError
                          ? translate(locale, "Check schedule settings.")
                          : preview
                            ? s(ruCopy.Schedules["Next run: "], "Next run: ") +
                              date(preview, draft.config.timezone)
                            : translate(locale, "Calculating…")}
                      </Text>
                    </>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  <Text variant="subheader-2">
                    {translate(locale, "When to stop")}
                  </Text>
                  <NumericField
                    label={translate(locale, "Maximum runs")}
                    value={runLimit}
                    onChange={(v) => {
                      form.setFieldValue("runLimit", v);
                      update({
                        maxRuns:
                          v === "" ? null : /^\d+$/.test(v) ? Number(v) : 0,
                      });
                    }}
                    error={
                      runLimit !== "" &&
                      (!/^\d+$/.test(runLimit) ||
                        Number(runLimit) < 1 ||
                        Number(runLimit) > 10000)
                        ? translate(locale, "Enter a number from 1 to 10000.")
                        : undefined
                    }
                    required={false}
                    help={translate(
                      locale,
                      "Leave blank for no limit or enter 1–10,000. Manual and cancelled runs count across the task’s lifetime. Skipped runs do not count. Editing keeps the total.",
                    )}
                  />
                  <Flex alignItems="center" gap="spacing-2">
                    <Checkbox
                      checked={draft.config.stopOnFailure === true}
                      onUpdate={(stopOnFailure) => update({ stopOnFailure })}
                      content={translate(
                        locale,
                        "Stop the schedule after a failure",
                      )}
                    />
                    <FieldHelp
                      label={translate(
                        locale,
                        "Stop the schedule after a failure",
                      )}
                      help={translate(
                        locale,
                        "A failure pauses the schedule and cancels pending runs. Leave off to continue at the next scheduled time.",
                      )}
                    />
                  </Flex>
                  <Card view="outlined">
                    <Box padding="spacing-4">
                      <Flex direction="column" gap="spacing-2">
                        <Text variant="subheader-2">
                          {translate(locale, "Work plan")}
                        </Text>
                        <Text>
                          {draft.name || translate(locale, "Untitled")} ·{" "}
                          {recurrence(draft.config)}
                        </Text>
                        <Text>
                          {translate(locale, "Result: ") +
                            (targetOptions.find(
                              (option) => option.value === targetKey,
                            )?.content ?? "—")}
                        </Text>
                        <Text color="secondary">
                          {draft.config.mode === "chat"
                            ? translate(locale, "No workspace commands")
                            : draft.config.approvalMode === "arbiter"
                              ? translate(
                                  locale,
                                  "Tools with reviewer approval",
                                )
                              : draft.config.approvalMode === "full"
                                ? translate(
                                    locale,
                                    "Full access · eligible actions approved automatically",
                                  )
                                : translate(
                                    locale,
                                    "Tools with your approval and exact saved rules",
                                  )}
                        </Text>
                      </Flex>
                    </Box>
                  </Card>
                  <Disclosure
                    summary={translate(locale, "If a run is delayed")}
                  >
                    <Flex
                      direction="column"
                      gap="spacing-4"
                      paddingBlock="spacing-3"
                    >
                      {label(
                        translate(locale, "After server downtime"),
                        <Select
                          aria-label={translate(locale, "Missed runs")}
                          value={[draft.config.misfire]}
                          options={[
                            {
                              value: "once",
                              content: translate(
                                locale,
                                "Run once on recovery",
                              ),
                            },
                            {
                              value: "skip",
                              content: translate(
                                locale,
                                "Skip until next occurrence",
                              ),
                            },
                          ]}
                          onUpdate={(v) =>
                            update({ misfire: v[0] as "once" | "skip" })
                          }
                        />,
                        translate(
                          locale,
                          "After a delay of over two minutes, run once on recovery or wait for the next scheduled time. Missed intervals never run back to back.",
                        ),
                      )}
                      {label(
                        translate(locale, "Previous run still active"),
                        <Select
                          aria-label={translate(locale, "Overlapping runs")}
                          value={[draft.config.concurrency]}
                          options={[
                            {
                              value: "wait",
                              content: translate(
                                locale,
                                "Wait — at most one pending run",
                              ),
                            },
                            {
                              value: "skip",
                              content: translate(locale, "Skip the new run"),
                            },
                          ]}
                          onUpdate={(v) =>
                            update({ concurrency: v[0] as "wait" | "skip" })
                          }
                        />,
                        translate(
                          locale,
                          "If the task is running or the conversation is busy, skip the new run or keep one pending until the wait limit. Further overlapping runs are skipped.",
                        ),
                      )}
                      {label(
                        s(ruCopy.Schedules["Device offline"], "Device offline"),
                        <Select
                          aria-label={s(
                            ruCopy.Schedules["Device offline"],
                            "Device offline",
                          )}
                          value={[draft.config.offline]}
                          options={[
                            {
                              value: "wait",
                              content: translate(locale, "Wait for connection"),
                            },
                            {
                              value: "skip",
                              content: translate(locale, "Skip this run"),
                            },
                          ]}
                          onUpdate={(v) =>
                            update({ offline: v[0] as "wait" | "skip" })
                          }
                        />,
                        translate(
                          locale,
                          "For a local folder, wait for the device to reconnect or skip this run. Commands never switch to the server.",
                        ),
                      )}
                      <NumericField
                        label={translate(locale, "Maximum wait, minutes")}
                        value={waitLimit}
                        onChange={(v) => {
                          form.setFieldValue("waitLimit", v);
                          update({
                            waitMinutes: /^\d+$/.test(v) ? Number(v) : 0,
                          });
                        }}
                        error={
                          !/^\d+$/.test(waitLimit) ||
                          Number(waitLimit) < 1 ||
                          Number(waitLimit) > 1440
                            ? translate(
                                locale,
                                "Enter a number from 1 to 1440.",
                              )
                            : undefined
                        }
                        help={translate(
                          locale,
                          "1–1,440 minutes, default 60. If the chat, device or request capacity stays unavailable, the run fails. This only limits the wait before work starts.",
                        )}
                      />
                      <Text color="secondary">
                        {translate(
                          locale,
                          "When clocks change, nonexistent local times are skipped; repeated times run once.",
                        )}
                      </Text>
                    </Flex>
                  </Disclosure>
                  {draft.id && (
                    <Text color="secondary">
                      {translate(
                        locale,
                        "Saving cancels pending runs. A run in progress keeps its previous settings. A paused schedule stays paused.",
                      )}
                    </Text>
                  )}
                </>
              )}
            </Flex>
          )}
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Cancel")}
          textButtonApply={
            step < 3 ? translate(locale, "Next") : translate(locale, "Save")
          }
          onClickButtonCancel={close}
          loading={busy}
          propsButtonApply={{
            disabled:
              step === 3
                ? !valid
                : step === 0
                  ? !(
                      draft?.name.trim() &&
                      draft.config.prompt.trim() &&
                      draft.config.model
                    )
                  : step === 2 && previewError,
          }}
          onClickButtonApply={() => {
            if (step < 3) {
              setStep(step + 1);
              return;
            }
            void act(async () => {
              if (!draft) return;
              await api.request(
                "/schedules" + (draft.id ? "/" + draft.id : ""),
                draft.id ? "PUT" : "POST",
                { name: draft.name, config: draft.config },
              );
              setDraft(null);
            });
          }}
        >
          {step > 0 && (
            <Button disabled={busy} onClick={() => setStep(step - 1)}>
              {translate(locale, "Back")}
            </Button>
          )}
        </Dialog.Footer>
      </Dialog>
      <Dialog
        open={confirmFullAccess}
        onOpenChange={setConfirmFullAccess}
        maxWidth="s"
      >
        <Dialog.Header
          caption={translate(locale, "Full access for this task?")}
        />
        <Dialog.Body>
          <Text>
            {translate(
              locale,
              "On every run, the agent can execute available commands, modify files, and call MCP tools without your approval.",
            )}
          </Text>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Cancel")}
          textButtonApply={translate(locale, "Choose full access")}
          propsButtonApply={{ view: "outlined-danger" }}
          onClickButtonCancel={() => setConfirmFullAccess(false)}
          onClickButtonApply={() => {
            update({ approvalMode: "full" });
            setConfirmFullAccess(false);
          }}
        />
      </Dialog>
      <Dialog
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        maxWidth="s"
      >
        <Dialog.Header caption={translate(locale, "Run again?")} />
        <Dialog.Body>
          <Text>
            {translate(
              locale,
              "This creates a new run using current task settings. The previous run may have changed files or an external service. Check its result before retrying.",
            )}
          </Text>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Cancel")}
          textButtonApply={translate(locale, "Run again")}
          onClickButtonCancel={() => setConfirm(null)}
          onClickButtonApply={() =>
            void act(async () => {
              if (!confirm) return;
              await api.request(
                "/schedules/" + confirm.task.id + "/run",
                "POST",
                { retryOf: confirm.run.id },
              );
              setConfirm(null);
            })
          }
        />
      </Dialog>
    </Flex>
  );
}
