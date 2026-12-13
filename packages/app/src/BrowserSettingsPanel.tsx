import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Flex, Text } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import { useDirtyGuard } from "./NavigationGuard.tsx";

type Settings = { captchaBypassEnabled: boolean };
const path = "/admin/browser-settings";

export function BrowserSettingsPanel({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: "ru" | "en";
}) {
  const s = (ru: string, en: string) => (locale === "ru" ? ru : en);
  const [saved, setSaved] = useState<boolean>();
  const [draft, setDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"loadError" | "saveError" | "saved">();
  const [reload, setReload] = useState(0);
  const dirty = saved !== undefined && saved !== draft;
  useDirtyGuard(dirty, () => setDraft(saved ?? false));
  useEffect(() => {
    const controller = new AbortController();
    setStatus(undefined);
    setSaved(undefined);
    void api
      .request<Settings>(path, "GET", undefined, { signal: controller.signal })
      .then((row) => {
        if (controller.signal.aborted) return;
        setSaved(row.captchaBypassEnabled);
        setDraft(row.captchaBypassEnabled);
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
        captchaBypassEnabled: draft,
      });
      setSaved(row.captchaBypassEnabled);
      setDraft(row.captchaBypassEnabled);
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
          "Макет для проверки интерфейса. Настройка задаёт начальное положение переключателя для всех пользователей. Автоматическое прохождение CAPTCHA не подключено.",
          "Interface preview. This sets the initial switch position for all users. Automated CAPTCHA handling is not connected.",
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
          <Checkbox
            checked={draft}
            disabled={busy}
            onUpdate={(value) => {
              setDraft(value);
              setStatus(undefined);
            }}
          >
            {s("Обход CAPTCHA (макет)", "CAPTCHA bypass (preview)")}
          </Checkbox>
          <Button
            view="action"
            disabled={!dirty || busy}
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
