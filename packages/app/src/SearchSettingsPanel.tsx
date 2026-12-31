import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help-locales.ts";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Flex,
  Label,
  Select,
  Text,
} from "@gravity-ui/uikit";
import { Field, FieldHelp, FieldLabel, LoadingPanel } from "@runoza/ui";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import type { SearchProviderView, SearchSettings } from "@runoza/contracts";
import { useDirtyGuard } from "./NavigationGuard.tsx";

const endpoint = "/admin/search-providers";
type Draft = SearchProviderView & { apiKey: string };
export function SearchSettingsPanel({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const s = (ru: string, en: string) =>
    locale === "ru" ? ru : translate(locale, en);
  const [settings, setSettings] = useState<SearchSettings>();
  const [draft, setDraft] = useState<Draft>();
  const [initial, setInitial] = useState<Draft>();
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  function edit(row?: Draft) {
    setDraft(row);
    setInitial(row);
    setError("");
    setNotice("");
    setDeleting(false);
  }
  useDirtyGuard(dirty, () => edit());
  useEffect(() => {
    let current = true;
    api
      .request<SearchSettings>(endpoint)
      .then((r) => {
        if (current) setSettings(r);
      })
      .catch(() => {
        if (current) setError(translate(locale, "Could not load providers."));
      });
    return () => {
      current = false;
    };
  }, [api, reload]);
  function update(changes: Partial<Draft>) {
    if (!draft) return;
    setNotice("");
    setError("");
    setDraft({ ...draft, ...changes });
  }
  async function submit(action: "test" | "save" | "delete") {
    if (!draft || busy) return;
    setBusy(action);
    setError("");
    setNotice("");
    const { id, apiKey, kind, enabled, preferred, name } = draft;
    const key = apiKey.trim() ? { apiKey: apiKey.trim() } : {};
    try {
      if (action === "test") {
        await api.request(endpoint + "/test", "POST", {
          kind,
          ...(id ? { id } : {}),
          ...key,
        });
        setNotice(
          translate(locale, "The provider responded to the test query."),
        );
      } else {
        const path = endpoint + (id ? "/" + id : "");
        if (action === "delete") await api.request(path, "DELETE");
        else
          await api.request(path, id ? "PUT" : "POST", {
            name: name.trim(),
            enabled,
            preferred,
            kind,
            ...key,
          });
        edit();
        setSettings(undefined);
        setReload((x) => x + 1);
        setNotice(
          action === "delete"
            ? translate(locale, "Connection removed.")
            : translate(locale, "Settings saved."),
        );
      }
    } catch (e) {
      const errors: Record<string, string> = {
        SEARCH_KEY_INVALID: translate(locale, "Provider rejected the API key."),
        SEARCH_QUOTA: translate(locale, "Provider credits exhausted."),
        SEARCH_NAME_TAKEN: translate(locale, "This name is already in use."),
        SEARCH_RATE_LIMITED: translate(
          locale,
          "Rate limit reached. Try again later.",
        ),
        SEARCH_TIMEOUT: translate(locale, "Provider timed out."),
      };
      setError(
        errors[e instanceof IdentityApiError ? e.code : ""] ??
          translate(locale, "Operation failed. Check settings and retry."),
      );
    } finally {
      setBusy("");
    }
  }
  const disabled = !!busy;
  const canTest = !!(draft?.id || draft?.apiKey.trim());
  return (
    <Flex direction="column" gap="spacing-4">
      <Text variant="subheader-2">{translate(locale, "Web search")}</Text>
      <Text color="secondary">
        {translate(
          locale,
          "The agent can search the web and read results. The provider receives search terms and page URLs. New runs use the updated connection list. Each call checks that the connection is still enabled and uses the current key.",
        )}
      </Text>
      {error && <Alert theme="danger" message={error} />}
      {notice && <Alert theme="success" message={notice} />}
      {!settings ? (
        error ? (
          <Button
            onClick={() => {
              setError("");
              setReload((x) => x + 1);
            }}
          >
            {translate(locale, "Retry")}
          </Button>
        ) : (
          <LoadingPanel label={translate(locale, "Loading settings")} />
        )
      ) : draft ? (
        <Card view="outlined" padding="spacing-4">
          <Flex direction="column" gap="spacing-4">
            <Text variant="subheader-2">
              {draft.id
                ? translate(locale, "Edit connection")
                : translate(locale, "Add provider")}
            </Text>
            {deleting ? (
              <>
                <Text>
                  {translate(
                    locale,
                    "Delete this connection and its saved key?",
                  )}{" "}
                  {draft.name}
                </Text>
                <Flex gap="spacing-2" wrap="wrap">
                  <Button
                    view="outlined-danger"
                    loading={disabled}
                    onClick={() => void submit("delete")}
                  >
                    {translate(locale, "Delete")}
                  </Button>
                  <Button
                    disabled={disabled}
                    onClick={() => setDeleting(false)}
                  >
                    {translate(locale, "Cancel")}
                  </Button>
                </Flex>
              </>
            ) : (
              <>
                <Flex direction="column" gap="spacing-1">
                  <FieldLabel
                    label={translate(locale, "Provider")}
                    help={modelHelp("searchKind", locale)}
                  />
                  <Select
                    aria-label={translate(locale, "Provider")}
                    disabled={disabled || !!draft.id}
                    value={[draft.kind]}
                    options={settings.kinds.map((k) => ({
                      value: k.id,
                      content: k.name,
                    }))}
                    onUpdate={([kind]) => {
                      if (kind) update({ kind });
                    }}
                  />
                </Flex>
                <Field
                  label={s(ruCopy.SearchSettingsPanel.Name, "Name")}
                  help={modelHelp("searchName", locale)}
                  value={draft.name}
                  onChange={(name) => update({ name })}
                  maxLength={60}
                  disabled={disabled}
                />
                <Field
                  label={translate(locale, "API key")}
                  help={modelHelp("searchKey", locale)}
                  type="password"
                  autoComplete="new-password"
                  value={draft.apiKey}
                  onChange={(apiKey) => update({ apiKey })}
                  required={!draft.id}
                  maxLength={1024}
                  disabled={disabled}
                  placeholder={
                    draft.id
                      ? translate(locale, "Leave blank to keep the current key")
                      : undefined
                  }
                />
                <Flex alignItems="center" gap="spacing-2">
                  <Checkbox
                    checked={draft.enabled}
                    disabled={disabled}
                    onUpdate={(enabled) =>
                      update({ enabled, preferred: enabled && draft.preferred })
                    }
                  >
                    {translate(locale, "Available to agent")}
                  </Checkbox>
                  <FieldHelp
                    label={translate(locale, "Available to agent")}
                    help={modelHelp("searchEnabled", locale)}
                  />
                </Flex>
                <Flex alignItems="center" gap="spacing-2">
                  <Checkbox
                    checked={draft.preferred}
                    disabled={
                      disabled || !draft.enabled || !!initial?.preferred
                    }
                    onUpdate={(preferred) => update({ preferred })}
                  >
                    {translate(locale, "Use by default")}
                  </Checkbox>
                  <FieldHelp
                    label={translate(locale, "Use by default")}
                    help={modelHelp("searchDefault", locale)}
                  />
                </Flex>
                <Text color="secondary">
                  {translate(
                    locale,
                    "Testing sends one search request and may use provider credits.",
                  )}
                </Text>
                <Flex gap="spacing-2" wrap="wrap">
                  <Button
                    view="action"
                    disabled={
                      disabled ||
                      !canTest ||
                      !draft.name.trim() ||
                      (!dirty && !!draft.id)
                    }
                    loading={busy === "save"}
                    onClick={() => void submit("save")}
                  >
                    {translate(locale, "Save")}
                  </Button>
                  <Button
                    disabled={disabled || !canTest}
                    loading={busy === "test"}
                    onClick={() => void submit("test")}
                  >
                    {translate(locale, "Test connection")}
                  </Button>
                  <Button disabled={disabled} onClick={() => edit()}>
                    {translate(locale, "Cancel")}
                  </Button>
                  {draft.id && (
                    <Button
                      view="flat-danger"
                      disabled={disabled}
                      onClick={() => setDeleting(true)}
                    >
                      {translate(locale, "Delete")}
                    </Button>
                  )}
                </Flex>
              </>
            )}
          </Flex>
        </Card>
      ) : (
        <>
          {!settings.providers.some((p) => p.enabled) && (
            <Text color="secondary">
              {translate(
                locale,
                "Search is off. Add a provider or enable a saved connection.",
              )}
            </Text>
          )}
          {settings.providers.map((p) => (
            <Card view="outlined" padding="spacing-4" key={p.id}>
              <Flex
                alignItems="center"
                justifyContent="space-between"
                wrap="wrap"
                gap="spacing-3"
              >
                <Flex direction="column" minWidth="0">
                  <Text variant="subheader-2" ellipsis>
                    {p.name}
                  </Text>
                  <Text color="secondary">
                    {settings.kinds.find((k) => k.id === p.kind)?.name ??
                      p.kind}
                  </Text>
                </Flex>
                <Flex alignItems="center" wrap="wrap" gap="spacing-2">
                  <Label theme={p.enabled ? "success" : "unknown"}>
                    {p.preferred
                      ? translate(locale, "Default")
                      : p.enabled
                        ? s(ruCopy.SearchSettingsPanel.Enabled, "Enabled")
                        : s(ruCopy.SearchSettingsPanel.Disabled, "Disabled")}
                  </Label>
                  <Button onClick={() => edit({ ...p, apiKey: "" })}>
                    {s(ruCopy.SearchSettingsPanel.Edit, "Edit")}
                  </Button>
                </Flex>
              </Flex>
            </Card>
          ))}
          <Flex>
            <Button
              view="action"
              onClick={() => {
                const kind = settings.kinds[0]!;
                edit({
                  id: "",
                  kind: kind.id,
                  name: settings.providers.length ? "" : kind.name,
                  apiKey: "",
                  enabled: true,
                  preferred: !settings.providers.some((p) => p.enabled),
                });
              }}
            >
              {translate(locale, "Add provider")}
            </Button>
          </Flex>
        </>
      )}
    </Flex>
  );
}
