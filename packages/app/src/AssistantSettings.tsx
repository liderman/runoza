import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help.ts";
import { imageFacts } from "./ImageModelSettings.tsx";
import type { ImageProfile } from "@runoza/contracts";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Flex,
  Select,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { FieldLabel, NumericField, LoadingPanel } from "@runoza/ui";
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
  imageAttempts: [
    "Попыток создания и редактирования изображений за запуск",
    "Image generation and edit attempts per run",
  ],
  visionTokens: [
    "Выходных токенов на анализ изображения",
    "Output tokens per image analysis",
  ],
};
const fields = (limits: AgentLimits) =>
  Object.fromEntries(limitKeys.map((key) => [key, String(limits[key])]));
type SpeechProvider = { id: string; name: string; kind: string };
type Config = {
  dictation_provider_id: string | null;
  dictation_model: string | null;
  agent_limits: AgentLimits;
  title_mode: "auto" | "manual" | "off";
  title_provider_id: string | null;
  title_model: string | null;
  vision_provider_id: string | null;
  vision_model: string | null;
  generation_provider_id?: string | null;
  generation_model?: string | null;
  edit_provider_id?: string | null;
  edit_model?: string | null;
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
  locale: Language;
}) {
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b));
  const [saved, setSaved] = useState<Config | null>(null),
    [draft, setDraft] = useState<Config | null>(null),
    [imageModels, setImageModels] = useState<
      (Model & { images: ImageProfile })[]
    >([]),
    [speech, setSpeech] = useState<SpeechProvider[]>([]),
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
    dictationProviders?: SpeechProvider[];
    models: Model[];
    imageModels?: (Model & { images: ImageProfile })[];
    selected: Model | null;
    autoSelected: Model | null;
  }) => {
    setSpeech(data.dictationProviders ?? []);
    const clean: Config = {
      dictation_provider_id: data.settings.dictation_provider_id ?? null,
      dictation_model: data.settings.dictation_model ?? null,
      agent_limits: { ...defaultLimits, ...data.settings.agent_limits },
      title_mode: data.settings.title_mode,
      title_provider_id: data.settings.title_provider_id,
      title_model: data.settings.title_model,
      vision_provider_id: data.settings.vision_provider_id ?? null,
      vision_model: data.settings.vision_model ?? null,
      generation_provider_id: data.settings.generation_provider_id,
      generation_model: data.settings.generation_model,
      edit_provider_id: data.settings.edit_provider_id,
      edit_model: data.settings.edit_model,
      max_agent_steps: data.settings.max_agent_steps,
      max_parallel_runs: data.settings.max_parallel_runs,
    };
    setLimits(fields(clean.agent_limits));
    setSaved(clean);
    setDraft(clean);
    setModels(data.models);
    setImageModels(data.imageModels ?? []);
    setAuto(data.autoSelected);
    setSteps(String(data.settings.max_agent_steps));
    setParallel(String(data.settings.max_parallel_runs));
  };
  useEffect(() => {
    setError("");
    void api
      .request<{
        settings: Config;
        dictationProviders?: SpeechProvider[];
        models: Model[];
        imageModels?: (Model & { images: ImageProfile })[];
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
  const provider = speech.find((p) => p.id === draft.dictation_provider_id);
  const titleMissing =
    draft.title_mode === "manual" &&
    !models.some(
      (m) =>
        m.id === draft.title_model && m.providerId === draft.title_provider_id,
    );
  const visionMissing =
    !!draft.vision_model &&
    !models.some(
      (m) =>
        m.id === draft.vision_model &&
        m.providerId === draft.vision_provider_id,
    );
  const imageFields = (["generation", "edit"] as const).map((key) => {
    const editing = key === "edit";
    const field = `${key}_model` as const;
    const provider = `${key}_provider_id` as const;
    const options = imageModels.filter((m) =>
      editing ? m.images.edit : m.images.generate,
    );
    const selected = options.find(
      (m) => m.id === draft[field] && m.providerId === draft[provider],
    );
    const missing = !!draft[field] && !selected;
    const label = editing
      ? s("Модель для редактирования изображений", "Image editing model")
      : s("Модель для создания изображений", "Image generation model");
    const value = draft[field]
      ? JSON.stringify([draft[provider], draft[field]])
      : "off";
    return {
      missing,
      control: (
        <Flex key={key} direction="column" gap="spacing-2">
          <FieldLabel
            label={label}
            help={modelHelp(editing ? "editModel" : "generationModel", locale)}
          />
          <Select
            width="max"
            aria-label={label}
            filterable
            disabled={busy}
            value={[value]}
            options={[
              { value: "off", content: s("Отключено", "Off") },
              ...(missing
                ? [
                    {
                      value,
                      content:
                        s("Недоступна", "Unavailable") + " · " + draft[field],
                      disabled: true,
                    },
                  ]
                : []),
              ...options.map((m) => ({
                value: JSON.stringify([m.providerId, m.id]),
                content: m.name + " · " + m.providerName,
              })),
            ]}
            onUpdate={([v]) => {
              const m = options.find(
                (m) => JSON.stringify([m.providerId, m.id]) === v,
              );
              setDraft({
                ...draft,
                [field]: m?.id ?? null,
                [provider]: m?.providerId ?? null,
              });
            }}
          />
          {selected && (
            <Text color="secondary">
              {imageFacts({ ...selected.images, edit: editing }, locale)}
            </Text>
          )}
          {missing && (
            <Alert
              theme="warning"
              message={s(
                "Модель недоступна. Выберите другую или отключите инструмент.",
                "Unavailable model. Select another one or turn this tool off.",
              )}
            />
          )}
        </Flex>
      ),
    };
  });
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
        <FieldLabel
          label={s("Названия бесед", "Conversation titles")}
          help={modelHelp("title", locale)}
        />
        <Select
          aria-label={s("Модель для названий", "Title model")}
          disabled={busy}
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
            ...(titleMissing
              ? [
                  {
                    value: titleKey,
                    content:
                      s("Недоступна", "Unavailable") +
                      " · " +
                      draft.title_model,
                    disabled: true,
                  },
                ]
              : []),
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
        {titleMissing && (
          <Alert
            theme="warning"
            message={s(
              "Модель для названий недоступна. Выберите другую модель, «Авто» или «Отключено».",
              "The title model is unavailable. Choose a different model, Auto or Off.",
            )}
          />
        )}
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
            "При ошибке генерации в названии остаётся начало вопроса. Ручное переименование сохраняется.",
            "If generation fails, the title uses the start of the question. Manual names are preserved.",
          )}
        </Text>
      </Flex>
      <Flex direction="column" gap="spacing-2">
        <Text variant="subheader-2">{s("Диктовка", "Dictation")}</Text>
        <Select
          aria-label={s(
            "Провайдер распознавания речи",
            "Speech recognition provider",
          )}
          disabled={busy}
          value={[draft.dictation_provider_id ?? "off"]}
          options={[
            { value: "off", content: s("Отключено", "Off") },
            ...(!provider && draft.dictation_provider_id
              ? [
                  {
                    value: draft.dictation_provider_id,
                    content: s(
                      "Подключение недоступно",
                      "Connection unavailable",
                    ),
                    disabled: true,
                  },
                ]
              : []),
            ...speech.map((p) => ({ value: p.id, content: p.name })),
          ]}
          onUpdate={([id]) => {
            const next = speech.find((p) => p.id === id);
            if (next?.id !== provider?.id || !next)
              setDraft({
                ...draft,
                dictation_provider_id: next?.id ?? null,
                dictation_model: next
                  ? next.kind === "openrouter"
                    ? "openai/whisper-large-v3-turbo"
                    : "TinyASR"
                  : null,
              });
          }}
        />
        {provider && (
          <TextInput
            value={draft.dictation_model ?? ""}
            disabled={busy}
            controlProps={{
              "aria-label": s(
                "Модель распознавания речи",
                "Speech recognition model",
              ),
              maxLength: 512,
            }}
            label={s("ID модели", "Model ID")}
            onUpdate={(dictation_model) =>
              setDraft({ ...draft, dictation_model })
            }
          />
        )}
        <Text color="secondary">
          {s(
            "Выберите подключение LiteLLM, OpenRouter или другой совместимый сервер и укажите ID модели для /audio/transcriptions. По кнопке «Готово» запись передаётся этому провайдеру. Текст остаётся в черновике.",
            "Choose LiteLLM, OpenRouter or another compatible connection and enter a model ID for /audio/transcriptions. Done sends the recording to this provider and inserts the text into your draft.",
          )}
        </Text>
      </Flex>
      <Flex direction="column" gap="spacing-2">
        <FieldLabel
          label={s("Распознавание изображений", "Image analysis")}
          help={modelHelp("vision", locale)}
        />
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
            "Модель анализирует вложения, изображения из рабочей папки, MCP и снимки экрана. В чат возвращается текст анализа.",
            "The model analyzes attachments, workspace files, MCP images and screenshots. The chat receives the analysis as text.",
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
      <Flex direction="column" gap="spacing-3">
        <Text variant="subheader-2">
          {s(
            "Создание и редактирование изображений",
            "Image generation and editing",
          )}
        </Text>
        <Text color="secondary">
          {s(
            "Каждая модель включает свой инструмент. Редактор получает выбранные исходники. Результат сохраняется в чате отдельным файлом.",
            "Each model enables its own tool. The editor receives the selected inputs. Results are saved as new chat attachments.",
          )}
        </Text>
        {imageFields.map((f) => f.control)}
        <Text color="secondary">
          {s(
            "Нет нужной модели? В разделе «Модели» обновите каталог, включите модель и проверьте её настройки в блоке «Изображения».",
            "Missing a model? Under Models, refresh the catalog, enable the model and check its Images settings.",
          )}
        </Text>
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
          "Один шаг — один ход модели, в том числе с вызовами инструментов. Последний шаг отведён для ответа. При 1 агент ответит без инструментов. Ноль снимает лимит шагов. По умолчанию 2000.",
          "One step is one model turn, including any tool calls. The last step is reserved for the answer. With 1, the agent answers without tools. Zero removes the step limit. The default is 2,000.",
        )}
      />
      {limitKeys.map((k) => {
        const [baseline, min, max] = limitRanges[k];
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
                    translate(
                      locale,
                      "Enter a whole number from {0} to {1}.",
                      min,
                      max,
                    ),
                  )
                : undefined
            }
            help={
              modelHelp(k, locale) +
              " " +
              s(
                `От ${min} до ${max}. По умолчанию ${baseline}.`,
                translate(
                  locale,
                  "Range {0}–{1}. Default {2}.",
                  min,
                  max,
                  baseline,
                ),
              )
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
            titleMissing ||
            (!!draft.dictation_provider_id &&
              (!provider || !draft.dictation_model?.trim())) ||
            visionMissing ||
            imageFields.some((f) => f.missing)
          }
          onClick={() => {
            setBusy(true);
            setError("");
            void api
              .request<{
                settings: Config;
                dictationProviders?: SpeechProvider[];
                models: Model[];
                imageModels?: (Model & { images: ImageProfile })[];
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
