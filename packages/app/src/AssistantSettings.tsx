import { useEffect, useState } from "react";
import { Alert, Button, Flex, Select, Text } from "@gravity-ui/uikit";
import { NumericField, LoadingPanel } from "@runoza/ui";
import { useDirtyGuard } from "./NavigationGuard.tsx";
import type { IdentityClient } from "@runoza/api-client";
import {
  defaultLimits,
  defaultMainSteps,
  limitKeys,
  limitRanges,
  maxStepSetting,
  type AgentLimits,
} from "@runoza/contracts";
const labels: Record<keyof AgentLimits, [string, string]> = {
  subagentSteps: [
    "Шагов на запуск каждого субагента",
    "Steps per child launch",
  ],
  codeMinutes: [
    "Активное время в режиме Code, минут",
    "Active Code time, minutes",
  ],
  depth: ["Глубина вложенности субагентов", "Maximum child depth"],
  children: ["Субагентов на весь запуск", "Children per run"],
  fileMiB: [
    "Виртуальные файлы на пользователя, МиБ",
    "Virtual storage per user, MiB",
  ],
  fileCount: ["Виртуальных файлов на пользователя", "Virtual files per user"],
  webResults: ["Результатов на один поиск", "Results per web search"],
  webPageChars: ["Символов на одну веб-страницу", "Characters per web page"],
  webPerMinute: [
    "Поиск и чтение веб-страниц в минуту на пользователя",
    "Web searches and reads per minute per user",
  ],
  visionTokens: [
    "Выходных токенов на анализ изображения",
    "Output tokens per image analysis",
  ],
};
const fields = (limits: AgentLimits) =>
  Object.fromEntries(limitKeys.map((key) => [key, String(limits[key])]));
type Config = {
  agent_limits: AgentLimits;
  title_mode: "auto" | "manual" | "off";
  title_provider_id: string | null;
  title_model: string | null;
  vision_provider_id: string | null;
  vision_model: string | null;
  max_agent_steps: number;
  max_parallel_runs: number;
};
type Model = {
  id: string;
  providerId: string;
  name: string;
  providerName: string;
};
export function AssistantSettings({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: "ru" | "en";
}) {
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : b);
  const [saved, setSaved] = useState<Config | null>(null),
    [draft, setDraft] = useState<Config | null>(null),
    [models, setModels] = useState<Model[]>([]),
    [auto, setAuto] = useState<Model | null>(null),
    [steps, setSteps] = useState(String(defaultMainSteps)),
    [limits, setLimits] = useState(fields(defaultLimits)),
    [parallel, setParallel] = useState("10"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0);
  const apply = (data: {
    settings: Config;
    models: Model[];
    selected: Model | null;
    autoSelected: Model | null;
  }) => {
    const clean: Config = {
      agent_limits: { ...defaultLimits, ...data.settings.agent_limits },
      title_mode: data.settings.title_mode,
      title_provider_id: data.settings.title_provider_id,
      title_model: data.settings.title_model,
      vision_provider_id: data.settings.vision_provider_id ?? null,
      vision_model: data.settings.vision_model ?? null,
      max_agent_steps: data.settings.max_agent_steps,
      max_parallel_runs: data.settings.max_parallel_runs,
    };
    setLimits(fields(clean.agent_limits));
    setSaved(clean);
    setDraft(clean);
    setModels(data.models);
    setAuto(data.autoSelected);
    setSteps(String(data.settings.max_agent_steps));
    setParallel(String(data.settings.max_parallel_runs));
  };
  useEffect(() => {
    setError("");
    void api
      .request<{
        settings: Config;
        models: Model[];
        selected: Model | null;
        autoSelected: Model | null;
      }>("/admin/assistant-settings")
      .then(apply)
      .catch(() =>
        setError(
          s("Не удалось загрузить настройки.", "Could not load settings."),
        ),
      );
  }, [reload]);
  useDirtyGuard(
    Boolean(
      draft &&
        saved &&
        (JSON.stringify(draft) !== JSON.stringify(saved) ||
          limitKeys.some((k) => limits[k] !== String(saved.agent_limits[k])) ||
          steps !== String(saved.max_agent_steps) ||
          parallel !== String(saved.max_parallel_runs)),
    ),
    () => {
      setDraft(saved);
      setLimits(fields(saved?.agent_limits ?? defaultLimits));
      setSteps(String(saved?.max_agent_steps ?? defaultMainSteps));
      setParallel(String(saved?.max_parallel_runs ?? 10));
    },
  );
  const invalid =
    !/^\d+$/.test(steps) || Number(steps) < 0 || Number(steps) > maxStepSetting;
  const badLimit = (key: keyof AgentLimits) => {
    const [, min, max] = limitRanges[key];
    const n = limits[key]!;
    return !/^\d+$/.test(n) || Number(n) < min || Number(n) > max;
  };
  const invalidParallel =
    !/^\d+$/.test(parallel) || Number(parallel) < 1 || Number(parallel) > 100;
  if (!draft)
    return error ? (
      <Alert
        theme="danger"
        message={error}
        actions={
          <Button onClick={() => setReload((v) => v + 1)}>
            {s("Повторить", "Retry")}
          </Button>
        }
      />
    ) : (
      <LoadingPanel label={s("Загрузка настроек", "Loading settings")} />
    );
  const visionMissing =
    !!draft.vision_model &&
    !models.some(
      (m) =>
        m.id === draft.vision_model &&
        m.providerId === draft.vision_provider_id,
    );
  const titleKey =
    draft.title_mode === "manual"
      ? JSON.stringify([draft.title_provider_id, draft.title_model])
      : draft.title_mode;
  return (
    <Flex direction="column" gap="spacing-5">
      <Text variant="header-1">
        {s("Поведение ассистента", "Assistant behavior")}
      </Text>
      {error && (
        <Alert theme="danger" message={error} onClose={() => setError("")} />
      )}
      <Flex direction="column" gap="spacing-2">
        <Text variant="subheader-2">
          {s("Названия бесед", "Conversation titles")}
        </Text>
        <Select
          aria-label={s("Модель для названий", "Title model")}
          value={[titleKey]}
          filterable
          options={[
            {
              value: "auto",
              content: s("Авто · быстрая модель", "Auto · fast model"),
            },
            {
              value: "off",
              content: s(
                "Отключено · начало вопроса",
                "Off · question excerpt",
              ),
            },
            ...models.map((m) => ({
              value: JSON.stringify([m.providerId, m.id]),
              content: m.name + " · " + m.providerName,
            })),
          ]}
          onUpdate={(v) => {
            const value = v[0]!;
            if (value === "auto" || value === "off")
              setDraft({
                ...draft,
                title_mode: value,
                title_provider_id: null,
                title_model: null,
              });
            else {
              const [provider, model] = JSON.parse(value);
              setDraft({
                ...draft,
                title_mode: "manual",
                title_provider_id: provider,
                title_model: model,
              });
            }
          }}
        />
        {draft.title_mode === "auto" && (
          <Text color="secondary">
            {s("Автоматически выбрана: ", "Automatically selected: ")}
            {auto
              ? auto.name + " · " + auto.providerName
              : s("нет доступной модели", "no available model")}
          </Text>
        )}
        <Text color="secondary">
          {s(
            "Используются только включённые модели. Авто предпочитает Flash Lite, Nano, Haiku, Mini и Flash, затем первую доступную модель. Один короткий запрос по первому вопросу; при ошибке остаётся начало вопроса. Ручное переименование не заменяется.",
            "Only enabled models are used. Auto prefers Flash Lite, Nano, Haiku, Mini and Flash, then the first available model. One short request uses the first question; failures fall back to its excerpt. Manual renames are preserved.",
          )}
        </Text>
      </Flex>
      <Flex direction="column" gap="spacing-2">
        <Text variant="subheader-2">
          {s("Распознавание изображений", "Image analysis")}
        </Text>
        <Select
          aria-label={s(
            "Модель для распознавания изображений",
            "Image analysis model",
          )}
          filterable
          disabled={busy}
          value={[
            draft.vision_model
              ? JSON.stringify([draft.vision_provider_id, draft.vision_model])
              : "off",
          ]}
          options={[
            { value: "off", content: s("Отключено", "Off") },
            ...(visionMissing
              ? [
                  {
                    value: JSON.stringify([
                      draft.vision_provider_id,
                      draft.vision_model,
                    ]),
                    content:
                      s("Недоступна", "Unavailable") +
                      " · " +
                      draft.vision_model,
                    disabled: true,
                  },
                ]
              : []),
            ...models.map((m) => ({
              value: JSON.stringify([m.providerId, m.id]),
              content: m.name + " · " + m.providerName,
            })),
          ]}
          onUpdate={([key]) => {
            const model = models.find(
              (m) => JSON.stringify([m.providerId, m.id]) === key,
            );
            setDraft({
              ...draft,
              vision_provider_id: model?.providerId ?? null,
              vision_model: model?.id ?? null,
            });
          }}
        />
        <Text color="secondary">
          {s(
            "Выберите модель с поддержкой изображений. Только она получает изображения из вложений, рабочей папки, MCP и снимки экрана. В чат возвращается текст анализа.",
            "Choose a model with image input. Only this model receives images from attachments, workspace files, MCP and screenshots. The chat receives the analysis as text.",
          )}
        </Text>
        {visionMissing && (
          <Alert
            theme="warning"
            title={s(
              "Выберите доступную модель или отключите распознавание.",
              "Choose an available model or turn off image analysis.",
            )}
          />
        )}
      </Flex>
      <NumericField
        label={s("Максимум шагов основного агента", "Maximum main agent steps")}
        value={steps}
        onChange={setSteps}
        error={
          invalid
            ? s(
                "Введите целое число от 0 до 1 000 000.",
                "Enter a whole number from 0 to 1,000,000.",
              )
            : undefined
        }
        help={s(
          "Один шаг — один ход агента. Последний шаг отведён для ответа. Ноль отключает ограничение шагов.",
          "One step is one agent turn. The last step is reserved for the answer. Zero disables the step limit.",
        )}
      />
      {limitKeys.map((k) => {
        const [, min, max] = limitRanges[k];
        return (
          <NumericField
            key={k}
            label={s(...labels[k])}
            value={limits[k]!}
            onChange={(value) => setLimits((prev) => ({ ...prev, [k]: value }))}
            error={
              badLimit(k)
                ? s(
                    `Введите целое число от ${min} до ${max}.`,
                    `Enter a whole number from ${min} to ${max}.`,
                  )
                : undefined
            }
            help={
              k === "codeMinutes"
                ? s(
                    "Ожидание согласия не учитывается. Время общее для всей команды.",
                    "The team shares active time. Approval waits are excluded.",
                  )
                : k === "depth" || k === "children"
                  ? s(
                      "Ноль отключает запуск субагентов.",
                      "Zero disables child launches.",
                    )
                  : min === 0
                    ? s(
                        "Ноль отключает ограничение.",
                        "Zero disables this limit.",
                      )
                    : undefined
            }
          />
        );
      })}
      <NumericField
        label={s(
          "Одновременные запуски на пользователя",
          "Concurrent responses per user",
        )}
        value={parallel}
        onChange={setParallel}
        error={
          invalidParallel
            ? s(
                "Введите целое число от 1 до 100.",
                "Enter a whole number from 1 to 100.",
              )
            : undefined
        }
        help={s(
          "По умолчанию 10 во всех диалогах пользователя, включая запуски в очереди и ожидание разрешения. В одном диалоге работает один агент. Текстовое уточнение к текущему заданию поступает ему на следующем шаге.",
          "Defaults to 10 across all conversations, including queued runs and pending approvals. One agent runs per conversation and receives text follow-ups on its next step.",
        )}
      />
      <Flex>
        <Button
          view="action"
          loading={busy}
          disabled={
            invalid ||
            limitKeys.some(badLimit) ||
            invalidParallel ||
            visionMissing
          }
          onClick={() => {
            setBusy(true);
            setError("");
            void api
              .request<{
                settings: Config;
                models: Model[];
                selected: Model | null;
                autoSelected: Model | null;
              }>("/admin/assistant-settings", "PUT", {
                ...draft,
                agent_limits: Object.fromEntries(
                  limitKeys.map((k) => [k, Number(limits[k])]),
                ),
                max_agent_steps: Number(steps),
                max_parallel_runs: Number(parallel),
              })
              .then(apply)
              .catch(() =>
                setError(
                  s(
                    "Не удалось сохранить. Проверьте доступность модели.",
                    "Could not save. Check model availability.",
                  ),
                ),
              )
              .finally(() => setBusy(false));
          }}
        >
          {s("Сохранить", "Save")}
        </Button>
      </Flex>
    </Flex>
  );
}
