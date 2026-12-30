import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useEffect, useState } from "react";
import { Display, LayoutHeaderCursor } from "@gravity-ui/icons";
import { Alert, Button, Flex, Icon, Label, Text } from "@gravity-ui/uikit";
import { FieldHelp, Panel } from "@runoza/ui";
import { accessHelp } from "./access-help.ts";
import type { DesktopBridge } from "@runoza/platform";

type Permission = "accessibility" | "screen";
export function ComputerSettings({
  bridge,
  locale,
}: {
  bridge: Pick<
    NonNullable<DesktopBridge["computer"]>,
    "permissions" | "openSettings"
  >;
  locale: Language;
}) {
  const ru = locale === "ru";
  const [status, setStatus] = useState<Record<Permission, boolean>>();
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<Permission>();
  useEffect(() => {
    let live = true,
      checking = false;
    const refresh = async () => {
      if (checking) return;
      checking = true;
      try {
        const value = await bridge.permissions?.();
        if (live) setStatus(value);
      } catch {
        if (live) setStatus(undefined);
      } finally {
        checking = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 2500);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [bridge]);
  async function open(kind: Permission) {
    setError(false);
    setPending(kind);
    try {
      await bridge.openSettings?.(kind, locale);
    } catch {
      setError(true);
    } finally {
      setPending(undefined);
    }
  }
  const rows = [
    {
      kind: "accessibility",
      icon: LayoutHeaderCursor,
      title: ru ? "Универсальный доступ" : translate(locale, "Accessibility"),
      detail: ru
        ? "Читать элементы выбранного окна. Для кликов и ввода дополнительно включите «Управление» при выборе окна."
        : translate(
            locale,
            "Read controls in a shared window. For clicks and typing also enable Control when sharing.",
          ),
    },
    {
      kind: "screen",
      icon: Display,
      title: ru ? "Запись экрана" : translate(locale, "Screen Recording"),
      detail: ru
        ? "Делать снимки выбранного окна и распознавать текст. Для работы по структуре окна это разрешение не требуется."
        : translate(
            locale,
            "Capture the shared window and recognize text. Optional when using only accessibility controls.",
          ),
    },
  ] as const;
  return (
    <Panel
      title={ru ? "Управление компьютером" : translate(locale, "Computer use")}
    >
      <Text>
        {ru
          ? "Откройте настройки macOS и включите Runóza. Если приложения нет в списке, перетащите его из плавающего окна."
          : translate(
              locale,
              "Open System Settings and turn on Runóza. If it is missing, drag it from the floating panel into the list.",
            )}
      </Text>
      <Flex direction="column" gap="spacing-5">
        {rows.map(({ kind, icon, title, detail }) => (
          <Flex key={kind} alignItems="center" gap="spacing-3" wrap="wrap">
            <Icon data={icon} size={22} />
            <Flex
              direction="column"
              gap="spacing-1"
              style={{ flex: "1 1 240px" }}
            >
              <Flex alignItems="center" wrap="wrap" gap="spacing-2">
                <Text variant="subheader-2">{title}</Text>
                <FieldHelp label={title} help={accessHelp[locale][kind]} />
                <Label
                  theme={
                    !status ? "unknown" : status[kind] ? "success" : "warning"
                  }
                >
                  {!status
                    ? ru
                      ? "Нет данных"
                      : translate(locale, "Unknown")
                    : status[kind]
                      ? ru
                        ? "Разрешено"
                        : translate(locale, "Allowed")
                      : ru
                        ? "Нет доступа"
                        : translate(locale, "Not allowed")}
                </Label>
              </Flex>
              <Text color="secondary">{detail}</Text>
            </Flex>
            <Button
              view="outlined"
              disabled={!!pending || !bridge.openSettings}
              loading={pending === kind}
              aria-label={
                (ru
                  ? "Открыть настройки · "
                  : translate(locale, "Open Settings · ")) + title
              }
              onClick={() => void open(kind)}
            >
              {ru ? "Открыть настройки" : translate(locale, "Open Settings")}
            </Button>
          </Flex>
        ))}
        {error && (
          <Alert
            theme="warning"
            message={
              ru
                ? "Откройте «Конфиденциальность и безопасность» в системных настройках Mac."
                : translate(
                    locale,
                    "Open Privacy & Security in System Settings.",
                  )
            }
          />
        )}
        <Text color="secondary">
          {ru
            ? "Если macOS попросит, перезапустите Runóza. Затем нажмите значок монитора в чате и выберите окна. Остановить доступ можно в любой момент сочетанием ⌘⇧."
            : translate(
                locale,
                "Restart Runóza if prompted by macOS. Then click the monitor in chat and select windows. Press ⌘⇧. to stop sharing at any time.",
              )}
        </Text>
      </Flex>
    </Panel>
  );
}
