import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { modelHelp } from "./model-help.ts";
import { FieldHelp, FieldLabel } from "@runoza/ui";
import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Flex, Select, Text } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import { useDirtyGuard } from "./NavigationGuard.tsx";

type Selection = { providerId: string; id: string };
type Settings = {
  captchaBypassEnabled: boolean;
  captchaModel: Selection | null;
};
type Model = Selection & { name: string; providerName: string };
const modelKey = (m?: Selection | null) =>
  m ? JSON.stringify([m.providerId, m.id]) : "";
const path = "/admin/browser-settings";

export function BrowserSettingsPanel({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const s = (ru: string, en: string) =>
    locale === "ru" ? ru : translate(locale, en);
  const [saved, setSaved] = useState<Settings>();
  const [models, setModels] = useState<Model[]>([]);
  const [draft, setDraft] = useState<Settings>({
    captchaBypassEnabled: false,
    captchaModel: null,
  });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"loadError" | "saveError" | "saved">();
  const [reload, setReload] = useState(0);
  const key = modelKey(draft.captchaModel);
  const missing = !!key && !models.some((m) => modelKey(m) === key);
  const dirty =
    !!saved &&
    (saved.captchaBypassEnabled !== draft.captchaBypassEnabled ||
      modelKey(saved.captchaModel) !== key);
  useDirtyGuard(dirty, () => {
    if (saved) setDraft(saved);
  });
  const label = s("Модель для CAPTCHA", "CAPTCHA model");
  useEffect(() => {
    const controller = new AbortController();
    setStatus(undefined);
    setSaved(undefined);
    void api
      .request<Settings & { models: Model[] }>(path, "GET", undefined, {
        signal: controller.signal,
      })
      .then((row) => {
        if (controller.signal.aborted) return;
        setModels(row.models ?? []);
        setSaved(row);
        setDraft(row);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("loadError");
      });
    return () => controller.abort();
  }, [api, reload]);
  async function save() {
    if (!dirty || busy) return;
    setBusy(true);
    setStatus(undefined);
    try {
      const row = await api.request<Settings>(path, "PUT", {
        captchaBypassEnabled: draft.captchaBypassEnabled,
        captchaModel: draft.captchaModel,
      });
      setSaved(row);
      setDraft(row);
      setStatus("saved");
    } catch {
      setStatus("saveError");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Flex direction="column" gap="spacing-4" alignItems="flex-start">
      <Text variant="header-1">
        {s("Настройки браузера", "Browser settings")}
      </Text>
      <Text color="secondary">
        {s(
          "Настройка задаёт начальное положение переключателя для всех пользователей.",
          "This setting controls the default switch position for all users.",
        )}
      </Text>
      {status === "loadError" ? (
        <>
          <Alert
            theme="danger"
            title={s(
              "Не удалось загрузить настройки.",
              "Could not load settings.",
            )}
          />
          <Button onClick={() => setReload((n) => n + 1)}>
            {s("Повторить", "Retry")}
          </Button>
        </>
      ) : saved === undefined ? (
        <Text color="secondary">{s("Загрузка…", "Loading…")}</Text>
      ) : (
        <>
          <Flex alignItems="center" gap="spacing-2">
            <Checkbox
              checked={draft.captchaBypassEnabled}
              disabled={busy}
              onUpdate={(value) => {
                setDraft({ ...draft, captchaBypassEnabled: value });
                setStatus(undefined);
              }}
            >
              {s("Обход CAPTCHA", "CAPTCHA bypass")}
            </Checkbox>
            <FieldHelp
              label={s("Обход CAPTCHA", "CAPTCHA bypass")}
              help={modelHelp("captchaDefault", locale)}
            />
          </Flex>
          <Flex
            direction="column"
            gap="spacing-2"
            style={{ width: "100%", maxWidth: 480 }}
          >
            <FieldLabel
              label={label}
              help={modelHelp("captchaModel", locale)}
            />
            <Select
              aria-label={label}
              filterable
              width="max"
              disabled={busy}
              value={[key]}
              options={[
                {
                  value: "",
                  content: s(
                    "Без модели · позвать человека напрямую",
                    "No model · ask the user directly",
                  ),
                },
                ...(missing
                  ? [
                      {
                        value: key,
                        content:
                          s("Недоступна", "Unavailable") +
                          " · " +
                          draft.captchaModel?.id,
                        disabled: true,
                      },
                    ]
                  : []),
                ...models.map((m) => ({
                  value: modelKey(m),
                  content: m.name + " · " + m.providerName,
                })),
              ]}
              onUpdate={([next]) => {
                const m = models.find((model) => modelKey(model) === next);
                setDraft({
                  ...draft,
                  captchaModel: m
                    ? { id: m.id, providerId: m.providerId }
                    : null,
                });
                setStatus(undefined);
              }}
            />
            <Text color="secondary">
              {s(
                "Субагент получит описание задачи и проверки. Ему могут быть доступны данные вкладки и результаты анализа изображений. Основную задачу продолжит модель чата.",
                "The helper receives a description of the task and check. It may also access tab details and image analysis results. The chat model continues the main task.",
              )}
            </Text>
            {missing && (
              <Alert
                theme="warning"
                title={s(
                  "Выберите доступную модель или вариант без модели.",
                  "Choose an available model or the no-model option.",
                )}
              />
            )}
          </Flex>
          <Button
            view="action"
            disabled={!dirty || busy || missing}
            loading={busy}
            onClick={() => void save()}
          >
            {s("Сохранить", "Save")}
          </Button>
          {status === "saved" && (
            <Text color="positive">
              {s("Настройки сохранены.", "Settings saved.")}
            </Text>
          )}
          {status === "saveError" && (
            <Alert
              theme="danger"
              title={s(
                "Не удалось сохранить настройки.",
                "Could not save settings.",
              )}
            />
          )}
        </>
      )}
    </Flex>
  );
}
