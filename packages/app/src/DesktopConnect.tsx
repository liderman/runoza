import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useState, useEffect } from "react";
import { Dialog, Text, Flex, Button, Alert } from "@gravity-ui/uikit";
import { FieldHelp } from "@runoza/ui";
import { accessHelp } from "./access-help.ts";
import type { IdentityClient } from "@runoza/api-client";
export function DesktopConnect({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const [code, setCode] = useState(
      new URLSearchParams(window.location.search).get("connectDevice") ?? "",
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [done, setDone] = useState(false);
  const ru = locale === "ru";
  return (
    <Dialog
      open={Boolean(code)}
      onOpenChange={(v) => {
        if (!v) setCode("");
      }}
      maxWidth="s"
    >
      <Dialog.Header
        caption={
          ru
            ? "Подключить Runóza Desktop"
            : translate(locale, "Connect Runóza Desktop")
        }
      />
      <Dialog.Body>
        <Flex direction="column" gap="spacing-3">
          {done ? (
            <Alert
              theme="success"
              title={
                ru
                  ? "Устройство подключено. Вернитесь в приложение."
                  : translate(locale, "Device connected. Return to the app.")
              }
            />
          ) : (
            <>
              <Text>
                {ru
                  ? "Сверьте код с приложением Runóza, которое вы открыли. Код действует пять минут. Устройство получит доступ к текущему аккаунту. На компьютере отдельно разрешите доступ к папке. Дальше команды зависят от правил и режима беседы."
                  : translate(
                      locale,
                      "Only approve a matching code from the Runóza app you opened. It expires in five minutes. This connects the device to your current account. Grant folder access separately on the computer. Rules and the chat mode then govern commands.",
                    )}
              </Text>
              <Text variant="display-1">{code}</Text>
            </>
          )}
          {error && <Alert theme="danger" title={error} />}
        </Flex>
      </Dialog.Body>
      <Dialog.Footer
        textButtonCancel={ru ? "Закрыть" : translate(locale, "Close")}
        textButtonApply={
          done
            ? undefined
            : ru
              ? "Подключить устройство"
              : translate(locale, "Connect device")
        }
        loading={busy}
        onClickButtonCancel={() => setCode("")}
        onClickButtonApply={() => {
          setBusy(true);
          void api
            .request("/desktop/approve", "POST", { code })
            .then(() => {
              setDone(true);
              history.replaceState(null, "", window.location.pathname);
            })
            .catch(() =>
              setError(
                ru
                  ? "Код недействителен или истёк. Начните подключение заново."
                  : translate(
                      locale,
                      "Code is invalid or expired. Start again.",
                    ),
              ),
            )
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}
export function DesktopDevices({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const [devices, setDevices] = useState<
      {
        id: string;
        name: string;
        last_seen: string | null;
        revoked_at: string | null;
      }[]
    >([]),
    [error, setError] = useState("");
  const load = () =>
    api
      .request<{ devices: typeof devices }>("/desktop/devices")
      .then((r) => setDevices(r.devices));
  useEffect(() => {
    void load().catch(() =>
      setError(
        locale === "ru"
          ? "Не удалось загрузить список устройств"
          : translate(locale, "Could not load devices"),
      ),
    );
  }, []);
  const ru = locale === "ru";
  return (
    <Flex direction="column" gap="spacing-3">
      <Text variant="subheader-2">
        {ru ? "Desktop-устройства" : translate(locale, "Desktop devices")}
      </Text>
      <Text color="secondary">
        {ru
          ? "Статус при открытии списка. Online означает, что приложение выходило на связь за последние 15 секунд. Чтобы обновить статус, откройте раздел заново."
          : translate(
              locale,
              "Status is checked when the list opens. Online means the app was in contact within the last 15 seconds. Reopen this section to refresh.",
            )}
      </Text>
      {error && <Alert theme="danger" title={error} />}
      {!error && !devices.length && (
        <Text color="secondary">
          {ru
            ? "Нет подключённых устройств"
            : translate(locale, "No connected devices")}
        </Text>
      )}
      {devices.map((d) => (
        <Flex
          key={d.id}
          wrap="wrap"
          alignItems="center"
          justifyContent="space-between"
          gap="spacing-3"
        >
          <Text className="agent-wrap">
            {d.name} ·{" "}
            {d.revoked_at
              ? ru
                ? "Доступ отозван"
                : translate(locale, "Revoked")
              : d.last_seen && Date.now() - Date.parse(d.last_seen) < 15000
                ? "Online"
                : "Offline"}
          </Text>
          <Flex alignItems="center" gap="spacing-2">
            <Button
              disabled={Boolean(d.revoked_at)}
              view="outlined-danger"
              onClick={() =>
                void api
                  .request("/desktop/devices/" + d.id + "/revoke", "POST", {})
                  .then(load)
                  .catch(() =>
                    setError(
                      ru
                        ? "Не удалось отозвать доступ"
                        : translate(locale, "Could not revoke device"),
                    ),
                  )
              }
            >
              {ru ? "Отозвать доступ" : translate(locale, "Revoke")}
            </Button>
            <FieldHelp
              label={ru ? "Отозвать доступ" : translate(locale, "Revoke")}
              help={accessHelp[locale].device}
            />
          </Flex>
        </Flex>
      ))}
    </Flex>
  );
}
