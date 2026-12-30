import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { ProviderChecks } from "./ProviderChecks.tsx";
import {
  addressFields,
  presetAddress,
  presetHint,
  type Preset,
} from "./provider-presets.ts";
import { modelHelp } from "./model-help.ts";
import { LoadingPanel } from "@runoza/ui";
import { useForm, useStore } from "@tanstack/react-form";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useDirtyGuard } from "./NavigationGuard.tsx";
import { useState } from "react";
import {
  Button,
  Select,
  Checkbox,
  Alert,
  Flex,
  Text,
  Card,
  Label,
  Dialog,
  Link,
  Box,
} from "@gravity-ui/uikit";
import { Field, FieldHelp, FieldLabel } from "@runoza/ui";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import type { ProviderView } from "@runoza/contracts";
import { ModelLogo } from "./ModelFacts.tsx";
import { chatText } from "./chat-locales.ts";
import { uxText } from "./ux-locales.ts";
import { providerForm, type ProviderDraft } from "./provider-form.ts";
const empty = (): ProviderDraft => ({
  name: "OpenRouter",
  kind: "openrouter",
  baseUrl: "https://openrouter.ai/api/v1",
  key: "",
  models: "",
  enabled: true,
  noAuth: false,
});
const draftFor = (p?: ProviderView): ProviderDraft =>
  p
    ? {
        name: p.name,
        kind: p.kind,
        baseUrl: p.base_url,
        key: "",
        models: p.models.join("\n"),
        enabled: p.enabled,
        noAuth: false,
      }
    : empty();
export function ProviderSettings({
  api,
  locale,
  onModels,
}: {
  onModels: () => void;
  api: IdentityClient;
  locale: Language;
}) {
  const ru = locale === "ru",
    t = chatText(locale),
    u = uxText(locale),
    [id, setId] = useState(""),
    [presetId, setPresetId] = useState("openrouter"),
    [part, setPart] = useState(""),
    [editing, setEditing] = useState(false),
    [checking, setChecking] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState<{
      theme: "success" | "warning";
      message: string;
    }>(),
    [errors, setErrors] = useState<ReturnType<typeof providerForm>["errors"]>(
      {},
    ),
    [pending, setPending] = useState<{
      provider?: ProviderView;
      close?: boolean;
    } | null>(null);
  const [defaults, setDefaults] = useState(empty);
  const form = useForm({ defaultValues: defaults });
  const draft = useStore(form.store, (state) => state.values);
  const atBaseline = useStore(form.store, (state) => state.isDefaultValue);
  const queryClient = useQueryClient();
  const queryKey = ["admin", "providers"] as const;
  const queryFn = async ({ signal }: { signal: AbortSignal }) =>
    (
      await api.request<{ providers: ProviderView[] }>(
        "/admin/providers",
        "GET",
        undefined,
        { signal },
      )
    ).providers;
  const query = useQuery({ queryKey, queryFn });
  const providers = query.data ?? [];
  const presetsQuery = useQuery({
    queryKey: ["admin", "provider-presets"],
    queryFn: ({ signal }) =>
      api.request<{
        presets: Preset[];
      }>("/admin/provider-presets", "GET", undefined, { signal }),
    staleTime: Infinity,
  });
  const presets = presetsQuery.data?.presets ?? [];

  const loading = query.isPending;
  const mutation = useMutation({
    mutationFn: (fn: () => Promise<void>) => fn(),
  });
  const busy = mutation.isPending;
  const original = providers.find((p) => p.id === id),
    dirty = editing && !atBaseline;
  const changed = providerForm(draft, original).changed;
  const preset = presets.find(
    (p) => p.id === (id ? original?.providerBrand : presetId),
  );
  const service = changed ? undefined : preset;
  const parameter =
    !id && preset?.parameter ? addressFields[preset.parameter] : undefined;
  const hint = service && presetHint(service.id, locale);
  const presetOptions = (known: boolean) =>
    presets
      .filter((p) => Boolean(p.docs) === known)
      .map((p) => ({ value: p.id, content: p.name }));
  const keyDescription =
    service?.id === "google-vertex" && (!id || changed)
      ? ru
        ? "Введите токен без префикса Bearer."
        : translate(locale, "Paste the token without the Bearer prefix.")
      : draft.noAuth
        ? modelHelp("noAuth", locale)
        : id && !changed
          ? u("keyKeep")
          : draft.kind === "openrouter" || service?.docs
            ? u("keyNew")
            : changed
              ? u("keyChanged")
              : u("keyLocal");
  const update = (patch: Partial<ProviderDraft>) => {
    for (const key of Object.keys(patch) as (keyof ProviderDraft)[]) {
      form.setFieldValue(key, patch[key]!);
    }
    setErrors({});
    setError("");
    setNotice(undefined);
  };
  useDirtyGuard(dirty, () => {
    form.reset();
    setEditing(false);
  });
  async function refresh() {
    await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
    return queryClient.fetchQuery({ queryKey, queryFn });
  }
  async function action(fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setNotice(undefined);
    try {
      await mutation.mutateAsync(fn);
    } catch (e) {
      setError(e instanceof IdentityApiError ? e.code : "error");
    }
  }
  function open(p?: ProviderView, close = false) {
    const d = draftFor(p);
    setPart("");
    setPresetId(p?.providerBrand ?? "openrouter");
    setDefaults(d);
    form.reset(d);
    setId(p?.id ?? "");
    setEditing(!close);
    setChecking(false);
    setError("");
    setNotice(undefined);
    setErrors({});
  }
  function choose(p?: ProviderView, close = false) {
    if (dirty) setPending({ provider: p, close });
    else open(p, close);
  }
  async function save() {
    const validated = providerForm({ ...draft, models: "" }, original);
    setErrors(validated.errors);
    if (Object.keys(validated.errors).length) return;
    await action(async () => {
      const { models: _models, ...payload } = validated.payload;
      const result = await api.request<{
        id: string;
        catalog?: { error?: string; manual?: boolean; count?: number };
      }>(
        "/admin/providers" + (id ? "/" + id : ""),
        id ? "PUT" : "POST",
        payload,
      );
      const all = await refresh();
      await queryClient.invalidateQueries({ queryKey: ["admin", "models"] });
      await queryClient.invalidateQueries({ queryKey: ["models"] });
      open(all.find((p) => p.id === result.id));
      setChecking(true);
      const code = result.catalog?.error;
      setNotice(
        code
          ? {
              theme: "warning",
              message: [
                "PROVIDER_AUTH",
                "PROVIDER_REGION",
                "PROVIDER_TRANSIENT",
              ].includes(code)
                ? u("providerSaved") + " " + t(code)
                : modelHelp("catalogFailed", locale),
            }
          : {
              theme: result.catalog?.count === 0 ? "warning" : "success",
              message:
                u("providerSaved") +
                " " +
                (result.catalog?.manual || result.catalog?.count === 0
                  ? ru
                    ? "Добавьте модель по ID в разделе «Модели»."
                    : translate(locale, "Add a model by ID under Models.")
                  : ru
                    ? "Включите нужные модели в разделе «Модели»."
                    : translate(
                        locale,
                        "Enable the models you need under Models.",
                      )),
            },
      );
    });
  }
  return (
    <Flex direction="column" gap="spacing-6">
      <Flex
        justifyContent="space-between"
        alignItems="center"
        gap="spacing-3"
        wrap="wrap"
      >
        <Text color="secondary">
          {providers.length ? u("selectProvider") : u("noProvidersHint")}
        </Text>
        <Flex gap="spacing-2" wrap="wrap">
          <Button size="l" onClick={onModels}>
            {locale === "ru"
              ? "Управлять моделями"
              : translate(locale, "Manage models")}
          </Button>
          <Button
            view="action"
            size="l"
            disabled={busy}
            onClick={() => choose()}
          >
            {t("addProvider")}
          </Button>
        </Flex>
      </Flex>
      {query.isError && <Alert theme="danger" message={t("error")} />}
      {loading ? (
        <LoadingPanel
          label={locale === "ru" ? "Загрузка" : translate(locale, "Loading")}
        />
      ) : (
        <Flex direction="column" gap="spacing-4" alignItems="stretch">
          <Flex direction="column" gap="spacing-3" width="100%" flexShrink={0}>
            {!providers.length && <Text>{u("noProviders")}</Text>}
            {providers.map((p) => (
              <Card key={p.id} view="outlined" padding="spacing-4">
                <Flex
                  alignItems="center"
                  justifyContent="space-between"
                  wrap="wrap"
                  gap="spacing-3"
                >
                  <Flex alignItems="center" gap="spacing-2" minWidth="0">
                    <ModelLogo brand={p.providerBrand} />
                    <Text variant="subheader-2" ellipsis>
                      {p.name}
                    </Text>
                  </Flex>
                  <Flex gap="spacing-2" wrap="wrap">
                    <Label theme={p.enabled ? "success" : "unknown"}>
                      {p.enabled ? t("enabled") : t("disabled")}
                    </Label>
                    <Text color="secondary">
                      {locale === "ru"
                        ? "Модели: "
                        : translate(locale, "Models: ")}
                      {p.models.length}
                    </Text>
                  </Flex>
                  <Flex gap="spacing-2" wrap="wrap">
                    <Button
                      disabled={busy}
                      onClick={() => {
                        open(p);
                        setChecking(true);
                      }}
                    >
                      {ru ? "Проверить" : translate(locale, "Test")}
                    </Button>
                    <Button
                      view={
                        p.id === id && editing ? "outlined-action" : "outlined"
                      }
                      disabled={busy}
                      onClick={() => choose(p)}
                    >
                      {u("edit")}
                    </Button>
                  </Flex>
                </Flex>
              </Card>
            ))}
          </Flex>
          <Box minWidth="0">
            {pending ? (
              <Dialog
                open
                onOpenChange={(value) => {
                  if (!value) setPending(null);
                }}
              >
                <Dialog.Header caption={u("unsaved")} />
                <Dialog.Body>{u("unsavedHint")}</Dialog.Body>
                <Dialog.Footer
                  textButtonCancel={u("cancel")}
                  textButtonApply={u("discard")}
                  onClickButtonCancel={() => setPending(null)}
                  onClickButtonApply={() => {
                    open(pending.provider, pending.close);
                    setPending(null);
                  }}
                />
              </Dialog>
            ) : editing ? (
              <Dialog
                open
                maxWidth="m"
                onOpenChange={(value) => {
                  if (!value && !busy) choose(undefined, true);
                }}
              >
                <Dialog.Header
                  caption={
                    checking
                      ? draft.name
                      : id
                        ? t("edit") + " · " + draft.name
                        : t("addProvider")
                  }
                />
                <Dialog.Body>
                  <Flex direction="column" gap="spacing-5">
                    {error && <Alert theme="danger" message={t(error)} />}{" "}
                    {notice && <Alert {...notice} />}
                    {checking ? (
                      <>
                        <ProviderChecks
                          key={id}
                          id={id}
                          api={api}
                          locale={locale}
                          manual={!!preset?.manual}
                          busy={busy}
                          onModels={onModels}
                          action={action}
                        />
                        <Flex
                          justifyContent="space-between"
                          gap="spacing-2"
                          wrap="wrap"
                        >
                          <Button
                            size="l"
                            disabled={busy}
                            onClick={() => open(original)}
                          >
                            {u("edit")}
                          </Button>
                          <Button
                            size="l"
                            view="action"
                            disabled={busy}
                            onClick={() => choose(undefined, true)}
                          >
                            {ru ? "Готово" : translate(locale, "Done")}
                          </Button>
                        </Flex>
                      </>
                    ) : (
                      <Flex
                        as="form"
                        noValidate
                        direction="column"
                        gap="spacing-5"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void save();
                        }}
                      >
                        {!id && presetsQuery.isError && (
                          <Alert
                            theme="warning"
                            message={
                              ru
                                ? "Список шаблонов не загрузился. Введите адрес вручную."
                                : translate(
                                    locale,
                                    "Could not load presets. Enter the endpoint manually.",
                                  )
                            }
                          />
                        )}
                        {!id && presets.length > 0 && (
                          <Flex direction="column" gap="spacing-2">
                            <FieldLabel
                              label={
                                locale === "ru"
                                  ? "Шаблон провайдера"
                                  : translate(locale, "Provider preset")
                              }
                              help={modelHelp("preset", locale)}
                            />
                            <Select
                              aria-label={
                                locale === "ru"
                                  ? "Шаблон провайдера"
                                  : translate(locale, "Provider preset")
                              }
                              size="l"
                              width="max"
                              popupWidth="fit"
                              filterable
                              disabled={busy}
                              filterPlaceholder={
                                ru
                                  ? "Найти по названию или адресу"
                                  : translate(locale, "Search by name or URL")
                              }
                              value={[presetId]}
                              filterOption={(option, filter) =>
                                [
                                  option.content,
                                  option.value,
                                  presets.find((p) => p.id === option.value)
                                    ?.baseUrl,
                                ]
                                  .join(" ")
                                  .toLowerCase()
                                  .includes(filter.trim().toLowerCase())
                              }
                              options={[
                                {
                                  value: "custom",
                                  content: ru
                                    ? "Свой сервер / LiteLLM"
                                    : translate(
                                        locale,
                                        "Custom server / LiteLLM",
                                      ),
                                },
                                {
                                  label: ru
                                    ? "Облачные API"
                                    : translate(locale, "Cloud APIs"),
                                  options: presetOptions(true),
                                },
                                {
                                  label: "models.dev",
                                  options: presetOptions(false),
                                },
                              ]}
                              onUpdate={(values) => {
                                const p = presets.find(
                                  (p) => p.id === values[0],
                                );
                                setPresetId(p?.id ?? "custom");
                                setPart("");
                                update({
                                  name: p?.name ?? "",
                                  kind: p?.kind ?? "compatible",
                                  baseUrl: p ? presetAddress(p, "") : "",
                                  key: "",
                                  noAuth: false,
                                });
                              }}
                            />
                          </Flex>
                        )}
                        {service?.docs && (
                          <Flex direction="column" gap="spacing-1">
                            {hint && <Text color="secondary">{hint}</Text>}
                            <Link
                              href={service.docs}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {ru
                                ? "Документация провайдера"
                                : translate(locale, "Provider documentation")}
                            </Link>
                          </Flex>
                        )}
                        <Field
                          label={t("providerName")}
                          help={modelHelp("providerName", locale)}
                          value={draft.name}
                          onChange={(name) => update({ name })}
                          maxLength={120}
                          error={errors.name ? u(errors.name) : undefined}
                          disabled={busy}
                        />
                        {(!preset || id) && (
                          <Flex direction="column" gap="spacing-2">
                            <FieldLabel
                              label={u("providerType")}
                              help={modelHelp("providerType", locale)}
                            />
                            <Select
                              aria-label={u("providerType")}
                              size="l"
                              disabled={busy}
                              value={[draft.kind]}
                              options={[
                                { value: "openrouter", content: "OpenRouter" },
                                {
                                  value: "compatible",
                                  content: "OpenAI-compatible / LiteLLM",
                                },
                              ]}
                              onUpdate={(v) => {
                                const kind = v[0] as ProviderDraft["kind"];
                                update({
                                  kind,
                                  baseUrl:
                                    kind === "openrouter"
                                      ? "https://openrouter.ai/api/v1"
                                      : "http://host.docker.internal:11434/v1",
                                  key: "",
                                  noAuth: false,
                                });
                              }}
                            />
                          </Flex>
                        )}
                        {parameter && preset && (
                          <Field
                            label={
                              locale === "ru"
                                ? parameter.ru
                                : translate(locale, parameter.en)
                            }
                            value={part}
                            onChange={(v) => {
                              setPart(v);
                              update({
                                baseUrl: presetAddress(preset, v),
                                key: "",
                              });
                            }}
                            disabled={busy}
                            placeholder={parameter.placeholder}
                            help={
                              (ru
                                ? "Пример — "
                                : translate(locale, "Example — ")) +
                              parameter.placeholder
                            }
                            error={
                              errors.baseUrl
                                ? (ru
                                    ? "Проверьте значение. Пример — "
                                    : translate(
                                        locale,
                                        "Check this value. Example — ",
                                      )) + parameter.placeholder
                                : undefined
                            }
                          />
                        )}
                        {!id && preset?.docs ? (
                          <Flex direction="column" gap="spacing-1" minWidth="0">
                            <Text color="secondary">{t("endpoint")}</Text>
                            <Text style={{ overflowWrap: "anywhere" }}>
                              {draft.baseUrl || preset.baseUrl}
                            </Text>
                          </Flex>
                        ) : (
                          <Field
                            label={t("endpoint")}
                            value={draft.baseUrl}
                            onChange={(baseUrl) => update({ baseUrl, key: "" })}
                            placeholder="https://example.com/v1"
                            maxLength={2048}
                            type="url"
                            help={
                              draft.kind === "openrouter"
                                ? u("openrouterUrl")
                                : u("endpointHelp")
                            }
                            error={
                              !parameter && errors.baseUrl
                                ? u(errors.baseUrl)
                                : undefined
                            }
                            disabled={busy}
                          />
                        )}
                        <Field
                          label={
                            service?.id === "google-vertex"
                              ? ru
                                ? "Токен доступа OAuth"
                                : translate(locale, "OAuth access token")
                              : u("providerKey")
                          }
                          value={draft.key}
                          onChange={(key) => update({ key })}
                          type="password"
                          autoComplete="new-password"
                          maxLength={4096}
                          required={!draft.noAuth && (!id || changed)}
                          disabled={
                            busy ||
                            draft.noAuth ||
                            Boolean(parameter && !draft.baseUrl)
                          }
                          help={modelHelp(
                            draft.kind === "openrouter"
                              ? "routerKey"
                              : "providerKey",
                            locale,
                          )}
                          description={keyDescription}
                          error={errors.key ? u(errors.key) : undefined}
                        />
                        {draft.kind === "compatible" && !service?.docs && (
                          <Flex alignItems="center" gap="spacing-2">
                            <Checkbox
                              checked={draft.noAuth}
                              disabled={busy}
                              onUpdate={(noAuth) => update({ noAuth, key: "" })}
                              content={u("noAuth")}
                            />
                            <FieldHelp
                              label={u("noAuth")}
                              help={modelHelp("noAuth", locale)}
                            />
                          </Flex>
                        )}
                        {!id && (
                          <Text color="secondary">
                            {preset?.manual
                              ? ru
                                ? "После сохранения добавьте модель по ID."
                                : translate(
                                    locale,
                                    "After saving, add a model by ID.",
                                  )
                              : ru
                                ? "При сохранении Runóza запросит каталог. Новые модели нужно включить отдельно."
                                : translate(
                                    locale,
                                    "Saving requests the catalog. New models start disabled.",
                                  )}
                          </Text>
                        )}
                        <Flex alignItems="center" gap="spacing-2">
                          <Checkbox
                            checked={draft.enabled}
                            onUpdate={(enabled) => update({ enabled })}
                            content={t("enabled")}
                            disabled={busy}
                          />
                          <FieldHelp
                            label={t("enabled")}
                            help={modelHelp("providerEnabled", locale)}
                          />
                        </Flex>
                        <Flex gap="spacing-3" wrap="wrap">
                          <Button
                            type="submit"
                            view="action"
                            size="l"
                            loading={busy}
                          >
                            {u("saveProvider")}
                          </Button>
                          <Button
                            size="l"
                            disabled={busy}
                            onClick={() => choose(undefined, true)}
                          >
                            {u("cancel")}
                          </Button>
                        </Flex>
                      </Flex>
                    )}
                  </Flex>
                </Dialog.Body>
              </Dialog>
            ) : error ? (
              <Alert theme="danger" message={t(error)} />
            ) : null}
          </Box>
        </Flex>
      )}
    </Flex>
  );
}
