import type { Language } from "@runoza/ui/language";
import { translate, localize } from "@runoza/ui/language";
import { FieldLabel, FieldHelp } from "@runoza/ui";
import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Disclosure,
  Flex,
  Select,
  Text,
  TextArea,
  TextInput,
} from "@gravity-ui/uikit";
import {
  validPlan,
  type ChatRun,
  type PlanContent,
  type PlanStep,
  type RunPlan,
} from "@runoza/contracts";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import { chatText } from "./chat-locales.ts";

const planStatus = localize({
  ru: {
    pending: "Запланировано",
    in_progress: "В работе",
    completed: "Завершено",
    blocked: "Заблокировано",
  },
  en: {
    pending: "Pending",
    in_progress: "In progress",
    completed: "Completed",
    blocked: "Blocked",
  },
});

function useRunPlan(api: IdentityClient, run: ChatRun, progress = false) {
  return useQuery({
    queryKey: ["run-plan", run.id, run.plan_version ?? 0],
    queryFn: ({ signal }) =>
      api.request<{ plan: RunPlan | null }>(
        "/runs/" + run.id + "/plan",
        "GET",
        undefined,
        { signal },
      ),
    placeholderData: (previous) =>
      previous?.plan?.runId === run.id ? previous : undefined,
    refetchInterval: progress ? 1000 : false,
    staleTime: 500,
  });
}

function PlanSteps({ plan, locale }: { plan: RunPlan; locale: Language }) {
  return (
    <ol className="run-plan-steps">
      {plan.steps.map((step) => (
        <li
          key={step.id}
          aria-current={step.status === "in_progress" ? "step" : undefined}
        >
          <Text className="agent-wrap">{step.title}</Text>
          {" · "}
          <Text
            color={
              step.status === "blocked"
                ? "warning"
                : step.status === "in_progress"
                  ? "brand"
                  : "secondary"
            }
          >
            {planStatus[locale][step.status]}
          </Text>
          {step.reason && (
            <Text as="div" color="secondary" className="agent-wrap">
              {step.reason}
            </Text>
          )}
        </li>
      ))}
    </ol>
  );
}

export function RunPlanProgress({
  api,
  run,
  locale,
  compact = false,
}: {
  api: IdentityClient;
  run: ChatRun;
  locale: Language;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const query = useRunPlan(api, run, true);
  const plan = query.data?.plan;
  if (!plan) return null;
  const done = plan.steps.filter((step) => step.status === "completed").length;
  const caption =
    locale === "ru"
      ? `План · ${done} из ${plan.steps.length} шагов`
      : translate(locale, "Plan · {0} of {1} steps", done, plan.steps.length);
  if (compact)
    return (
      <>
        <Button
          className="run-plan-trigger"
          width="max"
          size="l"
          ref={trigger}
          view="outlined"
          aria-haspopup="dialog"
          aria-expanded={expanded}
          onClick={() => setExpanded(true)}
        >
          {caption}
        </Button>
        <Dialog
          open={expanded}
          returnFocus={trigger}
          onOpenChange={setExpanded}
          aria-label={caption}
          maxWidth="s"
        >
          <Dialog.Header caption={caption} />
          <Dialog.Body>
            <div className="run-plan-sheet">
              <Text className="agent-wrap">{plan.summary}</Text>
              <PlanSteps plan={plan} locale={locale} />
            </div>
          </Dialog.Body>
          <Dialog.Footer
            textButtonApply={
              locale === "ru" ? "Скрыть план" : translate(locale, "Hide plan")
            }
            onClickButtonApply={() => setExpanded(false)}
          />
        </Dialog>
      </>
    );
  return (
    <Card view="outlined" padding="spacing-2" className="run-plan-progress">
      <Disclosure
        summary={caption}
        expanded={expanded}
        onUpdate={setExpanded}
        arrowPosition="end"
        keepMounted={false}
      >
        <div className="run-plan-progress-steps">
          <PlanSteps plan={plan} locale={locale} />
        </div>
      </Disclosure>
    </Card>
  );
}

export function RunPlanPanel({
  api,
  run,
  locale,
  editable = false,
  onExecute,
  disabled = false,
}: {
  api: IdentityClient;
  run: ChatRun;
  locale: Language;
  editable?: boolean;
  onExecute?: (plan: RunPlan) => Promise<unknown>;
  disabled?: boolean;
}) {
  const ru = locale === "ru";
  const client = useQueryClient();
  const query = useRunPlan(api, run);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState<RunPlan | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const plan = query.data?.plan;
  const labels = planStatus[locale];
  const change = (index: number, patch: Partial<PlanStep>) =>
    setEditing(
      (p) =>
        p && {
          ...p,
          steps: p.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)),
        },
    );
  if (run.intent !== "plan" || run.status !== "completed" || query.isPending)
    return null;
  async function save() {
    if (!editing || !validPlan(editing)) return;
    setSaving(true);
    setError("");
    try {
      const content: PlanContent = {
        summary: editing.summary,
        steps: editing.steps,
      };
      await api.request("/runs/" + run.id + "/plan", "PUT", {
        expectedVersion: editing.version,
        plan: content,
      });
      await client.invalidateQueries({ queryKey: ["run-plan", run.id] });
      setEditing(null);
    } catch (e) {
      setError(
        e instanceof IdentityApiError
          ? chatText(locale)(e.code)
          : ru
            ? "Не удалось сохранить план"
            : translate(locale, "Could not save plan"),
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <Card view="outlined" padding="spacing-3" className="run-plan-panel">
      <Flex direction="column" gap="spacing-2">
        <Text variant="subheader-1">
          {plan && (editable || onExecute)
            ? ru
              ? "Подтвердите план"
              : translate(locale, "Review and approve the plan")
            : ru
              ? "План задачи"
              : translate(locale, "Task plan")}
        </Text>
        {query.isError && (
          <Flex gap="spacing-2">
            <Text color="warning">
              {ru
                ? "План не обновлён"
                : translate(locale, "Plan could not be refreshed")}
            </Text>
            <Button size="s" onClick={() => void query.refetch()}>
              {ru ? "Обновить" : translate(locale, "Refresh")}
            </Button>
          </Flex>
        )}
        {!plan && !query.isError && (
          <Text>
            {ru
              ? "Сохранённого плана пока нет."
              : translate(locale, "No saved plan yet.")}
          </Text>
        )}
        {plan && (
          <>
            <Text className="agent-wrap">{plan.summary}</Text>
            <Disclosure
              summary={
                ru
                  ? `Шаги: ${plan.steps.length}`
                  : translate(locale, "Steps: {0}", plan.steps.length)
              }
              expanded={expanded && !accepting}
              onUpdate={setExpanded}
            >
              <PlanSteps plan={plan} locale={locale} />
            </Disclosure>
          </>
        )}
        <Flex gap="spacing-2" wrap="wrap">
          {editable && (
            <Button
              ref={editTrigger}
              disabled={query.isError || accepting}
              onClick={() => {
                setError("");
                setEditing(
                  plan ?? {
                    runId: run.id,
                    version: 0,
                    summary: "",
                    steps: [{ id: "step-1", title: "", status: "pending" }],
                  },
                );
              }}
            >
              {ru
                ? plan
                  ? "Изменить план"
                  : "Создать план"
                : plan
                  ? translate(locale, "Edit plan")
                  : translate(locale, "Create plan")}
            </Button>
          )}
          {onExecute && plan && (
            <Button
              view="action"
              disabled={disabled || query.isError || Boolean(editing)}
              loading={accepting}
              onClick={async () => {
                if (accepting) return;
                setAccepting(true);
                try {
                  await onExecute(plan);
                } finally {
                  setAccepting(false);
                }
              }}
            >
              {ru
                ? "Подтвердить и начать"
                : translate(locale, "Approve and start")}
            </Button>
          )}
        </Flex>
      </Flex>
      <Dialog
        open={Boolean(editing)}
        returnFocus={editTrigger}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null);
        }}
        aria-label={ru ? "Изменить план" : translate(locale, "Edit plan")}
        maxWidth="m"
      >
        <Dialog.Header
          caption={ru ? "Изменить план" : translate(locale, "Edit plan")}
        />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            {error && (
              <>
                <Alert theme="danger" message={error} />
                <Button
                  disabled={saving}
                  onClick={async () => {
                    const latest = await query.refetch();
                    if (latest.data?.plan) {
                      setEditing(latest.data.plan);
                      setError("");
                    }
                  }}
                >
                  {ru
                    ? "Загрузить сохранённую версию"
                    : translate(locale, "Load saved version")}
                </Button>
              </>
            )}
            <FieldLabel
              label={ru ? "Задача" : translate(locale, "Task")}
              help={
                ru
                  ? "Опишите ожидаемый результат и ограничения. Сохранение обновляет план. Для начала работы подтвердите план отдельно."
                  : translate(
                      locale,
                      "Describe the expected result and constraints. Saving updates the plan. Approve the plan separately to start work.",
                    )
              }
            />
            <TextArea
              value={editing?.summary ?? ""}
              controlProps={{
                maxLength: 2000,
                "aria-label": ru ? "Задача" : translate(locale, "Task"),
              }}
              disabled={saving}
              onUpdate={(summary) => setEditing((p) => p && { ...p, summary })}
            />
            {editing?.steps.map((s, i) => (
              <Flex direction="column" gap="spacing-1" key={s.id}>
                <Flex gap="spacing-2" alignItems="center">
                  <TextInput
                    label={(ru ? "Шаг " : translate(locale, "Step ")) + (i + 1)}
                    value={s.title}
                    controlProps={{ maxLength: 500 }}
                    disabled={saving}
                    onUpdate={(title) => change(i, { title })}
                  />
                  <FieldHelp
                    label={(ru ? "Шаг " : translate(locale, "Step ")) + (i + 1)}
                    help={
                      ru
                        ? "Запишите одно конкретное действие. В плане нужен хотя бы один шаг, максимум — 20."
                        : translate(
                            locale,
                            "Enter one concrete action. A plan needs between 1 and 20 steps.",
                          )
                    }
                  />
                </Flex>
                <Flex gap="spacing-2" alignItems="center">
                  <Select
                    aria-label={
                      (ru
                        ? "Статус шага "
                        : translate(locale, "Step status ")) +
                      (i + 1)
                    }
                    value={[s.status]}
                    options={Object.entries(labels).map(([value, content]) => ({
                      value,
                      content,
                    }))}
                    disabled={saving}
                    onUpdate={(v) =>
                      change(i, { status: v[0] as PlanStep["status"] })
                    }
                  />
                  <FieldHelp
                    label={
                      (ru
                        ? "Статус шага "
                        : translate(locale, "Step status ")) +
                      (i + 1)
                    }
                    help={
                      ru
                        ? "Оставьте будущие шаги запланированными. В работе может быть только один шаг. Для заблокированного шага укажите причину."
                        : translate(
                            locale,
                            "Keep future steps pending. Only one step can be in progress. A blocked step requires a reason.",
                          )
                    }
                  />
                </Flex>
                {s.status === "blocked" && (
                  <Flex gap="spacing-2" alignItems="center">
                    <TextInput
                      label={
                        ru ? "Причина блокировки" : translate(locale, "Blocker")
                      }
                      value={s.reason ?? ""}
                      controlProps={{ maxLength: 1000 }}
                      disabled={saving}
                      onUpdate={(reason) => change(i, { reason })}
                    />
                    <FieldHelp
                      label={
                        ru ? "Причина блокировки" : translate(locale, "Blocker")
                      }
                      help={
                        ru
                          ? "Укажите, чего не хватает для продолжения, например доступа к файлу. Без причины заблокированный шаг не сохранится."
                          : translate(
                              locale,
                              "Describe what is missing, such as file access. A blocked step cannot be saved without a reason.",
                            )
                      }
                    />
                  </Flex>
                )}
                <Button
                  view="flat"
                  disabled={saving || editing.steps.length === 1}
                  onClick={() =>
                    setEditing(
                      (p) =>
                        p && {
                          ...p,
                          steps: p.steps.filter((x) => x.id !== s.id),
                        },
                    )
                  }
                >
                  {ru
                    ? `Удалить шаг ${i + 1}`
                    : translate(locale, "Remove step {0}", i + 1)}
                </Button>
              </Flex>
            ))}
            <Button
              disabled={saving || (editing?.steps.length ?? 0) >= 20}
              onClick={() =>
                setEditing(
                  (p) =>
                    p && {
                      ...p,
                      steps: [
                        ...p.steps,
                        {
                          id: crypto.randomUUID(),
                          title: "",
                          status: "pending",
                        },
                      ],
                    },
                )
              }
            >
              {ru ? "Добавить шаг" : translate(locale, "Add step")}
            </Button>
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={ru ? "Отмена" : translate(locale, "Cancel")}
          textButtonApply={ru ? "Сохранить" : translate(locale, "Save")}
          onClickButtonCancel={() => setEditing(null)}
          onClickButtonApply={() => void save()}
          propsButtonCancel={{ disabled: saving }}
          propsButtonApply={{
            loading: saving,
            disabled: !validPlan(editing),
          }}
        />
      </Dialog>
    </Card>
  );
}
