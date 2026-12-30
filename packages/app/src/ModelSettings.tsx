import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help.ts";
import { ImageModelSettings, imageSummary } from "./ImageModelSettings.tsx";
import { LoadingPanel } from "@runoza/ui";
import { CatalogRows } from "./CatalogRows.tsx";
import { ModelFacts, ModelLogo, modelSummary } from "./ModelFacts.tsx";
import { useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Accordion,
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  Flex,
  Label,
  Loader,
  Select,
  Switch,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import { NumericField, Field, FieldHelp, FieldLabel } from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import { IdentityApiError } from "@runoza/api-client";
import {
  imageProfile,
  modelDetails,
  reasoningLevels,
  type CatalogModel,
  type ModelOverride,
  type ReasoningProfile,
} from "@runoza/contracts";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";
type Catalog = {
  models: CatalogModel[];
  providers: {
    id: string;
    name: string;
    enabled: boolean;
    catalog_synced_at: string | null;
    providerBrand?: string;
    catalog_error: string | null;
    manualCatalog?: boolean;
  }[];
};
const key = (m: CatalogModel) => JSON.stringify([m.providerId, m.id]);
export function ModelSettings({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const ru = locale === "ru",
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [editing, setEditing] = useState<CatalogModel | null>(null),
    [expanded, setExpanded] = useState<Record<string, boolean>>({}),
    [manual, setManual] = useState(false),
    [manualId, setManualId] = useState(""),
    [manualProvider, setManualProvider] = useState("");
  const [defaults, setDefaults] = useState({
    override: {} as ModelOverride,
    outputLimit: "",
    contextLimit: "",
  });
  const form = useForm({ defaultValues: defaults });
  const draft = useStore(form.store, (state) => state.values.override);
  const outputLimit = useStore(form.store, (state) => state.values.outputLimit);
  const contextLimit = useStore(
    form.store,
    (state) => state.values.contextLimit,
  );
  const setContextLimit = (value: string) =>
    form.setFieldValue("contextLimit", value);
  const invalidContextLimit =
    contextLimit !== "" &&
    (!/^\d+$/.test(contextLimit) ||
      !Number.isSafeInteger(Number(contextLimit)) ||
      Number(contextLimit) < 1024 ||
      Number(contextLimit) > 2147483647);
  const atBaseline = useStore(form.store, (state) => state.isDefaultValue);
  const setDraft = (
    value: ModelOverride | ((previous: ModelOverride) => ModelOverride),
  ) => form.setFieldValue("override", value);
  const setOutputLimit = (value: string) =>
    form.setFieldValue("outputLimit", value);
  const queryClient = useQueryClient();
  const queryKey = ["admin", "models"] as const;
  const queryFn = ({ signal }: { signal: AbortSignal }) =>
    api.request<Catalog>("/admin/models", "GET", undefined, { signal });
  const catalogQuery = useQuery({ queryKey, queryFn });
  const catalog = catalogQuery.data ?? { models: [], providers: [] };
  const initialEnabled = useRef(new Map<string, boolean>());
  const guard = useNavigationGuard();
  const dirty = Boolean(editing && !atBaseline);
  const invalidOutputLimit =
    outputLimit !== "" &&
    (!/^\d+$/.test(outputLimit) ||
      !Number.isSafeInteger(Number(outputLimit)) ||
      Number(outputLimit) < 1);
  const guardKey = useDirtyGuard(dirty, () => setEditing(null));
  const close = () => guard.navigate(() => setEditing(null), guardKey);
  async function load() {
    await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
    return queryClient.fetchQuery({ queryKey, queryFn });
  }
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof IdentityApiError
          ? e.code
          : ru
            ? "Не удалось выполнить действие"
            : translate(locale, "Action failed"),
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void action(async () => {
      const first = await queryClient.fetchQuery({ queryKey, queryFn });
      setLoading(false);
      for (const p of first.providers)
        if (
          !p.manualCatalog &&
          (!p.catalog_synced_at ||
            Date.now() - new Date(p.catalog_synced_at).getTime() > 86400000)
        )
          await api.request("/admin/providers/" + p.id + "/catalog", "POST");
      await load();
    }).finally(() => setLoading(false));
  }, []);
  // Build once per catalog. Editing a model should not rebuild the search
  // index or change which entries were enabled when this screen opened.
  const index = useMemo(
    () =>
      catalog.models.map((m) => {
        const id = key(m);
        if (!initialEnabled.current.has(id))
          initialEnabled.current.set(id, m.enabled);
        return {
          m,
          id,
          initial: initialEnabled.current.get(id)!,
          text: [
            m.id,
            m.name,
            m.group,
            m.group === "Other" && ru ? "Другие" : "",
            m.reasoning
              ? ru
                ? "Рассуждения"
                : translate(locale, "Reasoning")
              : "",
            m.providerName,
            ...imageSummary(
              imageProfile(
                m.kind ?? "compatible",
                m.metadata.images,
                m.override.images,
              ),
              locale,
            ),
            ...modelSummary(m.metadata.reference, locale),
          ]
            .join(" ")
            .toLocaleLowerCase(),
        };
      }),
    [catalog.models, locale],
  );
  const { filtered, groups } = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const filtered: CatalogModel[] = [];
    const byGroup = new Map<string, typeof index>();
    for (const entry of index) {
      if (!entry.text.includes(term)) continue;
      filtered.push(entry.m);
      const group = byGroup.get(entry.m.group);
      if (group) group.push(entry);
      else byGroup.set(entry.m.group, [entry]);
    }
    const groups = Array.from(byGroup, ([name, items]) => {
      items.sort(
        (a, b) =>
          Number(b.initial) - Number(a.initial) ||
          a.m.name.localeCompare(b.m.name),
      );
      return {
        name,
        models: items.map((item) => item.m),
        initial: items[0]!.initial,
      };
    }).sort(
      (a, b) =>
        Number(b.initial) - Number(a.initial) || a.name.localeCompare(b.name),
    );
    return { filtered, groups };
  }, [index, query]);
  async function toggle(models: CatalogModel[], enabled: boolean) {
    if (models.length > 2000) {
      setError(modelHelp("bulkLimit", locale));
      return;
    }
    await action(async () => {
      await api.request("/admin/models", "PATCH", {
        models: models.map(({ providerId, id }) => ({ providerId, id })),
        enabled,
      });
      setSelected([]);
      await load();
    });
  }
  const selection = useMemo(() => new Set(selected), [selected]);
  const picked = useMemo(
    () =>
      index.filter((entry) => selection.has(entry.id)).map((entry) => entry.m),
    [selection, index],
  );
  const profile = draft.reasoning;
  const sources = {
    provider: ru ? "Данные провайдера" : translate(locale, "Provider metadata"),
    builtin: ru ? "Встроенный профиль" : translate(locale, "Built-in profile"),
    manual: ru ? "Настроено вручную" : translate(locale, "Manual override"),
    unknown: ru ? "Не определено" : translate(locale, "Unknown"),
  };
  // The dialog edits a private draft. Keep the underlying virtualized list
  // mounted without redrawing its controls on every keystroke.
  const modelList = useMemo(
    () => (
      <Accordion>
        {groups.map((g) => (
          <Accordion.Item
            key={g.name}
            value={g.name}
            summary={`${g.name === "Other" ? (ru ? "Другие" : translate(locale, "Other")) : g.name} · ${g.models.filter((m) => m.enabled).length} / ${g.models.length}`}
            expanded={expanded[g.name] ?? (Boolean(query) || g.initial)}
            onUpdate={(v) => setExpanded((e) => ({ ...e, [g.name]: v }))}
          >
            <Flex direction="column" gap="spacing-3">
              <Flex gap="spacing-2" wrap="wrap" alignItems="center">
                <Button
                  disabled={busy}
                  onClick={() => void toggle(g.models, true)}
                >
                  {ru ? "Включить группу" : translate(locale, "Enable group")}
                  {query
                    ? ru
                      ? " (найденные)"
                      : translate(locale, " (matching)")
                    : ""}
                </Button>
                <Button
                  disabled={busy}
                  onClick={() => void toggle(g.models, false)}
                >
                  {ru ? "Выключить группу" : translate(locale, "Disable group")}
                  {query
                    ? ru
                      ? " (найденные)"
                      : translate(locale, " (matching)")
                    : ""}
                </Button>
                <FieldHelp
                  label={g.name}
                  help={modelHelp("groupActions", locale)}
                />
              </Flex>
              <CatalogRows ids={g.models.map(key)} label={g.name}>
                {(index) => {
                  const m = g.models[index]!;
                  return (
                    <Flex
                      key={key(m)}
                      className="model-catalog-row"
                      gap="spacing-3"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <Checkbox
                        disabled={busy}
                        checked={selection.has(key(m))}
                        controlProps={{
                          "aria-label":
                            (ru ? "Выбрать " : translate(locale, "Select ")) +
                            m.name,
                        }}
                        onUpdate={(v) =>
                          setSelected((s) =>
                            v ? [...s, key(m)] : s.filter((k) => k !== key(m)),
                          )
                        }
                      />
                      <Box flexGrow={1} minWidth="0">
                        <Button
                          view="flat"
                          onClick={() => {
                            setEditing(m);
                            const values = {
                              override: structuredClone(m.override),
                              contextLimit: String(
                                m.override.contextLength ?? "",
                              ),
                              outputLimit: String(
                                m.override.maxOutputTokens ?? "",
                              ),
                            };
                            setDefaults(values);
                            form.reset(values);
                          }}
                        >
                          <Flex
                            as="span"
                            alignItems="center"
                            gap="spacing-2"
                            minWidth="0"
                          >
                            <ModelLogo
                              brand={m.metadata.reference?.modelBrand}
                              fallback={m.providerBrand}
                            />
                            <Text as="span" ellipsis>
                              {m.name}
                            </Text>
                          </Flex>
                        </Button>
                        <Text
                          as="div"
                          variant="caption-2"
                          color="secondary"
                          ellipsis
                        >
                          {[
                            m.id,
                            m.providerName,
                            ...imageSummary(
                              imageProfile(
                                m.kind ?? "compatible",
                                m.metadata.images,
                                m.override.images,
                              ),
                              locale,
                            ),
                            ...modelSummary(m.metadata.reference, locale),
                          ].join(" · ")}
                        </Text>
                      </Box>
                      {m.reasoning && (
                        <Label>
                          {ru ? "Рассуждения" : translate(locale, "Reasoning")}
                        </Label>
                      )}
                      <Flex alignItems="center" gap="spacing-2">
                        <Switch
                          checked={m.enabled}
                          disabled={busy}
                          controlProps={{
                            "aria-label":
                              (ru
                                ? "Доступность "
                                : translate(locale, "Availability ")) + m.name,
                          }}
                          onUpdate={(v) => void toggle([m], v)}
                        />
                        <FieldHelp
                          label={
                            (ru
                              ? "Доступность "
                              : translate(locale, "Availability ")) + m.name
                          }
                          help={modelHelp("availability", locale)}
                        />
                      </Flex>
                    </Flex>
                  );
                }}
              </CatalogRows>
            </Flex>
          </Accordion.Item>
        ))}
      </Accordion>
    ),
    [groups, expanded, selection, query, locale, busy, api, queryClient, form],
  );
  return (
    <Flex direction="column" gap="spacing-5">
      <Flex direction="column" gap="spacing-2">
        <Text color="secondary">
          {ru
            ? "При открытии обновляются каталоги старше суток. Новые модели выключены. Ваши настройки сохраняются."
            : translate(
                locale,
                "Opening this page refreshes catalogs older than 24 hours. New models start disabled. Your settings are preserved.",
              )}
        </Text>
      </Flex>
      <Flex gap="spacing-2" wrap="wrap">
        {catalog.providers.map((p) =>
          p.manualCatalog ? (
            <Button
              key={p.id}
              disabled={busy}
              onClick={() => {
                setManualProvider(p.id);
                setManualId("");
                setManual(true);
              }}
            >
              {ru ? "Добавить по ID" : translate(locale, "Add by ID")} ·{" "}
              {p.name}
            </Button>
          ) : (
            <Flex key={p.id} alignItems="center" gap="spacing-2" wrap="wrap">
              <Button
                disabled={busy}
                onClick={() =>
                  void action(async () => {
                    await api.request(
                      "/admin/providers/" + p.id + "/catalog",
                      "POST",
                    );
                    await load();
                  })
                }
              >
                <Flex as="span" alignItems="center" gap="spacing-2">
                  <ModelLogo brand={p.providerBrand} />
                  <span>
                    {ru ? "Обновить" : translate(locale, "Refresh")} {p.name}
                  </span>
                </Flex>
              </Button>
              <Text
                variant="caption-2"
                color={p.catalog_error ? "danger" : "secondary"}
              >
                {p.catalog_error
                  ? ru
                    ? "Не удалось обновить каталог. Прежние записи сохранены."
                    : translate(
                        locale,
                        "Refresh failed. Existing entries are preserved.",
                      )
                  : p.catalog_synced_at
                    ? new Date(p.catalog_synced_at).toLocaleString(locale)
                    : ru
                      ? "Ещё не загружен"
                      : translate(locale, "Not loaded")}
                {!p.enabled
                  ? ru
                    ? " · подключение выключено"
                    : translate(locale, " · connection disabled")
                  : ""}
              </Text>
            </Flex>
          ),
        )}
      </Flex>
      {error && <Alert theme="danger" message={error} />}
      <Flex gap="spacing-3" wrap="wrap" alignItems="center">
        <Box flexGrow={1}>
          <TextInput
            size="l"
            value={query}
            onUpdate={(v) => {
              setQuery(v);
              setSelected([]);
            }}
            placeholder={
              ru
                ? "Поиск по модели, группе или провайдеру"
                : translate(locale, "Search models, groups or providers")
            }
            controlProps={{
              "aria-label": ru
                ? "Поиск моделей"
                : translate(locale, "Search models"),
            }}
            hasClear
          />
        </Box>
        <FieldHelp
          label={ru ? "Поиск моделей" : translate(locale, "Search models")}
          help={modelHelp("filter", locale)}
        />
        <Button
          disabled={busy || !catalog.providers.length}
          onClick={() => {
            setManualProvider(catalog.providers[0]?.id ?? "");
            setManualId("");
            setManual(true);
          }}
        >
          {ru ? "Добавить по ID" : translate(locale, "Add by ID")}
        </Button>
      </Flex>
      <Flex gap="spacing-3" alignItems="center" wrap="wrap">
        <Flex alignItems="center" gap="spacing-2">
          <Checkbox
            disabled={busy || !filtered.length}
            checked={
              filtered.length > 0 &&
              filtered.every((m) => selection.has(key(m)))
            }
            indeterminate={
              selected.length > 0 &&
              !filtered.every((m) => selection.has(key(m)))
            }
            onUpdate={(v) => setSelected(v ? filtered.map(key) : [])}
            content={`${ru ? "Выбрать найденные" : translate(locale, "Select matching")} (${filtered.length})`}
          />
          <FieldHelp
            label={
              ru ? "Выбрать найденные" : translate(locale, "Select matching")
            }
            help={modelHelp("selectMatching", locale)}
          />
        </Flex>
        <Text color="secondary">
          {ru ? "Выбрано" : translate(locale, "Selected")}: {picked.length}
        </Text>
        <Button
          disabled={busy || !picked.length}
          onClick={() => void toggle(picked, true)}
        >
          {ru ? "Включить" : translate(locale, "Enable")}
        </Button>
        <Button
          disabled={busy || !picked.length}
          onClick={() => void toggle(picked, false)}
        >
          {ru ? "Выключить" : translate(locale, "Disable")}
        </Button>
      </Flex>
      {loading ? (
        <LoadingPanel
          label={locale === "ru" ? "Загрузка" : translate(locale, "Loading")}
        />
      ) : !groups.length ? (
        <Text color="secondary">
          {ru ? "Модели не найдены" : translate(locale, "No models found")}
        </Text>
      ) : (
        modelList
      )}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(v) => {
          if (!v && !busy) close();
        }}
        maxWidth="m"
      >
        <Dialog.Header caption={editing?.name ?? ""} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-4">
            {error && <Alert theme="danger" message={error} />}
            <Text color="secondary">
              {editing?.id} · {editing?.providerName}
            </Text>
            {editing && (
              <ModelFacts
                reference={editing.metadata.reference}
                description={editing.metadata.description}
                contextLength={
                  editing.override.contextLength ??
                  editing.metadata.contextLength
                }
                maxOutputTokens={editing.maxOutputTokens}
                locale={locale}
              />
            )}
            {editing && (
              <ImageModelSettings
                model={editing}
                value={draft.images}
                locale={locale}
                onChange={(v) =>
                  setDraft((d) => {
                    const next = { ...d };
                    if (v) next.images = v;
                    else delete next.images;
                    return next;
                  })
                }
              />
            )}
            <Field
              required={false}
              maxLength={100}
              label={ru ? "Группа" : translate(locale, "Group")}
              help={modelHelp("group", locale)}
              value={draft.group ?? ""}
              placeholder={
                editing
                  ? modelDetails(
                      editing.id,
                      editing.kind ?? "compatible",
                      editing.metadata,
                    ).group
                  : undefined
              }
              onChange={(group) => setDraft((d) => ({ ...d, group }))}
            />
            <NumericField
              required={false}
              label={
                ru
                  ? "Контекст модели, токенов"
                  : translate(locale, "Model context tokens")
              }
              value={contextLimit}
              onChange={setContextLimit}
              placeholder={String(
                editing?.metadata.contextLength ??
                  (editing?.kind === "compatible"
                    ? editing.metadata.reference?.contextLength
                    : undefined) ??
                  131072,
              )}
              help={
                ru
                  ? "Укажите общий размер окна для входа и ответа в токенах. Пустое поле использует каталог. Для совместимого API Runóza также проверит справочник. Если данных нет, Runóza примет размер окна за 131 072 токена."
                  : translate(
                      locale,
                      "Enter the total token window for input and output together. Leave blank for the catalog value. For compatible APIs, Runóza also checks the reference data. If unknown, Runóza assumes 131,072 tokens.",
                    )
              }
              error={
                invalidContextLimit
                  ? ru
                    ? "Введите целое число от 1024 до 2 147 483 647."
                    : translate(
                        locale,
                        "Enter a whole number from 1024 to 2,147,483,647.",
                      )
                  : undefined
              }
            />
            <NumericField
              required={false}
              label={
                ru
                  ? "Максимальный ответ, токенов"
                  : translate(locale, "Maximum output tokens")
              }
              value={outputLimit}
              onChange={setOutputLimit}
              placeholder={
                editing?.metadata.maxOutputTokens
                  ? String(editing.metadata.maxOutputTokens)
                  : ru
                    ? "Определяет провайдер"
                    : translate(locale, "Provider default")
              }
              description={
                editing?.metadata.maxOutputTokens
                  ? `${ru ? "Из каталога" : translate(locale, "Catalog limit")}: ${editing.metadata.maxOutputTokens}`
                  : ru
                    ? "Провайдер не сообщил лимит ответа."
                    : translate(
                        locale,
                        "No output limit reported by the provider.",
                      )
              }
              help={
                ru
                  ? "Укажите лимит ответа в токенах, оставив место для вопроса и истории. Пустое поле берёт лимит из каталога. Если он неизвестен, длину определит провайдер. Рассуждения могут входить в лимит."
                  : translate(
                      locale,
                      "Set a token limit for the answer, leaving room for the question and history. Leave blank for the catalog limit. If unknown, the provider determines the length. Reasoning may count toward the limit.",
                    )
              }
              error={
                invalidOutputLimit
                  ? ru
                    ? "Введите положительное целое число."
                    : translate(locale, "Enter a positive whole number.")
                  : undefined
              }
            />
            <FieldLabel
              label={
                ru
                  ? "Профиль рассуждений"
                  : translate(locale, "Reasoning profile")
              }
              help={modelHelp("profile", locale)}
            />
            {editing && (
              <Text color="secondary">{sources[editing.reasoningSource]}</Text>
            )}
            <Select
              aria-label={
                ru
                  ? "Профиль рассуждений"
                  : translate(locale, "Reasoning profile")
              }
              value={[
                draft.reasoning === undefined
                  ? "auto"
                  : draft.reasoning === null
                    ? "none"
                    : "manual",
              ]}
              options={[
                {
                  value: "auto",
                  content: ru
                    ? "Определять автоматически"
                    : translate(locale, "Automatic"),
                },
                {
                  value: "none",
                  content: ru
                    ? "Не поддерживаются"
                    : translate(locale, "Not supported"),
                },
                {
                  value: "manual",
                  content: ru
                    ? "Настроить вручную"
                    : translate(locale, "Manual configuration"),
                },
              ]}
              onUpdate={(v) =>
                setDraft((d) => {
                  const n = { ...d };
                  if (v[0] === "auto") delete n.reasoning;
                  else
                    n.reasoning =
                      v[0] === "none"
                        ? null
                        : (editing?.reasoning ?? {
                            transport: "reasoning_effort",
                            levels: ["low", "medium", "high"],
                          });
                  return n;
                })
              }
            />
            {profile && (
              <>
                <FieldLabel
                  label={
                    ru ? "Способ передачи" : translate(locale, "Request format")
                  }
                  help={
                    ru
                      ? "Выберите формат, который принимает API подключения. LiteLLM обычно использует reasoning_effort. Бюджет thinking должен быть меньше лимита ответа."
                      : translate(
                          locale,
                          "Choose the format accepted by your endpoint. LiteLLM usually accepts reasoning_effort. Thinking budget must be smaller than the output limit.",
                        )
                  }
                />
                <Select
                  aria-label={
                    ru ? "Способ передачи" : translate(locale, "Request format")
                  }
                  value={[profile.transport]}
                  options={[
                    "openrouter",
                    "reasoning_effort",
                    "thinking_budget",
                    "enable_thinking",
                  ].map((value) => ({ value, content: value }))}
                  onUpdate={(v) =>
                    setDraft((d) => ({
                      ...d,
                      reasoning: {
                        ...profile,
                        transport: v[0] as ReasoningProfile["transport"],
                      },
                    }))
                  }
                />
                <FieldLabel
                  label={
                    ru
                      ? "Доступные уровни"
                      : translate(locale, "Available levels")
                  }
                  help={modelHelp("levels", locale)}
                />
                <Flex gap="spacing-3" wrap="wrap">
                  {reasoningLevels.map((level) => (
                    <Checkbox
                      key={level}
                      content={
                        level === "none"
                          ? ru
                            ? "Выключено"
                            : translate(locale, "Off")
                          : level
                      }
                      checked={profile.levels.includes(level)}
                      onUpdate={(v) =>
                        setDraft((d) => ({
                          ...d,
                          reasoning: {
                            ...profile,
                            levels: reasoningLevels.filter((l) =>
                              l === level ? v : profile.levels.includes(l),
                            ),
                            defaultLevel:
                              profile.defaultLevel === level && !v
                                ? undefined
                                : profile.defaultLevel,
                          },
                        }))
                      }
                    />
                  ))}
                </Flex>
                <FieldLabel
                  label={
                    ru
                      ? "Уровень по умолчанию"
                      : translate(locale, "Default level")
                  }
                  help={modelHelp("defaultLevel", locale)}
                />
                <Select
                  aria-label={
                    ru
                      ? "Уровень по умолчанию"
                      : translate(locale, "Default level")
                  }
                  value={[profile.defaultLevel ?? ""]}
                  options={[
                    {
                      value: "",
                      content: ru
                        ? "По умолчанию провайдера"
                        : translate(locale, "Provider default"),
                    },
                    ...profile.levels.map((value) => ({
                      value,
                      content: value,
                    })),
                  ]}
                  onUpdate={(v) =>
                    setDraft((d) => ({
                      ...d,
                      reasoning: {
                        ...profile,
                        defaultLevel: v[0] || undefined,
                      },
                    }))
                  }
                />
                {profile.transport === "thinking_budget" &&
                  profile.levels
                    .filter((l) => l !== "none")
                    .map((level) => (
                      <Field
                        key={level}
                        label={`${level} · ${ru ? "бюджет токенов" : translate(locale, "token budget")} (≥1024)`}
                        help={modelHelp("budget", locale)}
                        value={String(profile.budgets?.[level] ?? 2048)}
                        onChange={(v) =>
                          setDraft((d) => ({
                            ...d,
                            reasoning: {
                              ...profile,
                              budgets: {
                                ...profile.budgets,
                                [level]: Number(v),
                              },
                            },
                          }))
                        }
                      />
                    ))}
              </>
            )}
            {draft.reasoning === undefined && editing?.reasoning && (
              <Text color="secondary">
                {ru
                  ? "Доступные уровни"
                  : translate(locale, "Available levels")}
                : {editing.reasoning.levels.join(", ")}.{" "}
                {ru ? "По умолчанию" : translate(locale, "Default")}:{" "}
                {editing.reasoning.defaultLevel ??
                  (ru
                    ? "на стороне провайдера"
                    : translate(locale, "provider default"))}
                .
              </Text>
            )}
            {!profile && (
              <Text color="secondary">
                {ru
                  ? "Автоматические параметры берутся из каталога провайдера, затем из встроенного справочника. Неизвестные уровни не предлагаются в чате."
                  : translate(
                      locale,
                      "Automatic settings use provider metadata, then the built-in registry. Unknown levels are not offered in chat.",
                    )}
              </Text>
            )}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={ru ? "Отмена" : translate(locale, "Cancel")}
          textButtonApply={ru ? "Сохранить" : translate(locale, "Save")}
          loading={busy}
          propsButtonApply={{
            disabled:
              invalidContextLimit ||
              invalidOutputLimit ||
              Boolean(profile && !profile.levels.length),
          }}
          onClickButtonCancel={close}
          onClickButtonApply={() =>
            void action(async () => {
              if (!editing) return;
              const value = structuredClone(draft);
              if (contextLimit) value.contextLength = Number(contextLimit);
              else delete value.contextLength;
              if (outputLimit) value.maxOutputTokens = Number(outputLimit);
              else delete value.maxOutputTokens;
              if (value.reasoning?.transport === "thinking_budget")
                value.reasoning.budgets = Object.fromEntries(
                  value.reasoning.levels
                    .filter((l) => l !== "none")
                    .map((l) => [l, value.reasoning?.budgets?.[l] ?? 2048]),
                );
              await api.request("/admin/models/settings", "PUT", {
                providerId: editing.providerId,
                id: editing.id,
                override: value,
              });
              setEditing(null);
              await load();
            })
          }
        />
      </Dialog>
      <Dialog open={manual} onOpenChange={setManual}>
        <Dialog.Header
          caption={
            ru ? "Добавить модель по ID" : translate(locale, "Add model by ID")
          }
        />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text color="secondary">
              {ru
                ? "Для подключений, которые не возвращают список моделей. Новая модель будет выключена."
                : translate(
                    locale,
                    "For endpoints without model discovery. The new model starts disabled.",
                  )}
            </Text>
            <FieldLabel
              label={ru ? "Подключение" : translate(locale, "Connection")}
              help={modelHelp("connection", locale)}
            />
            <Select
              aria-label={ru ? "Подключение" : translate(locale, "Connection")}
              value={[manualProvider]}
              options={catalog.providers.map((p) => ({
                value: p.id,
                content: p.name,
              }))}
              onUpdate={(v) => setManualProvider(v[0] ?? "")}
            />
            <Field
              label={ru ? "ID модели" : translate(locale, "Model ID")}
              help={modelHelp("modelId", locale)}
              value={manualId}
              maxLength={200}
              onChange={setManualId}
            />
            {error && <Alert theme="danger" message={error} />}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={ru ? "Отмена" : translate(locale, "Cancel")}
          textButtonApply={ru ? "Добавить" : translate(locale, "Add")}
          loading={busy}
          propsButtonApply={{ disabled: !manualId.trim() || !manualProvider }}
          onClickButtonCancel={() => setManual(false)}
          onClickButtonApply={() =>
            void action(async () => {
              await api.request("/admin/models/settings", "PUT", {
                providerId: manualProvider,
                id: manualId.trim(),
                override: {},
              });
              setManual(false);
              await load();
            })
          }
        />
      </Dialog>
    </Flex>
  );
}
