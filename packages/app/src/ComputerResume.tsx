import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Button, Flex, Text } from "@gravity-ui/uikit";
import type { DesktopBridge } from "@runoza/platform";
import { useEffect, useState } from "react";

type Props = {
  bridge: NonNullable<DesktopBridge["computer"]>;
  id: string;
  run: string;
  locale: Language;
  disabled: boolean;
  resume: () => Promise<false | undefined>;
};

export function ComputerResume({
  bridge,
  id,
  run,
  locale,
  disabled,
  resume,
}: Props) {
  const [granted, setGranted] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const ru = locale === "ru";
  useEffect(() => {
    let seq = 0;
    const refresh = async () => {
      const key = ++seq;
      const ticket = await bridge.screenResume?.(id).catch(() => null);
      if (key === seq)
        setGranted(ticket?.run === run ? ticket.granted : undefined);
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      ++seq;
      window.removeEventListener("focus", refresh);
    };
  }, [bridge, id, run]);
  if (granted === undefined) return null;
  function dismiss() {
    setGranted(undefined);
    void bridge.clearScreenResume?.(id).catch(() => {});
  }
  async function proceed() {
    setPending(true);
    try {
      if (!granted) await bridge.openSettings?.("screen", locale);
      else if ((await resume()) !== false) dismiss();
    } finally {
      setPending(false);
    }
  }
  return (
    <Flex alignItems="center" gap="spacing-2" wrap="wrap" role="status">
      <Text color="secondary">
        {granted
          ? ru
            ? "Запись экрана разрешена. При продолжении агент заново запросит доступ к окну."
            : translate(
                locale,
                "Screen Recording is allowed. The agent will ask to share the window again when you continue.",
              )
          : ru
            ? "Разрешите запись экрана для Runóza. Если macOS предложит перезапуск, подтвердите его."
            : translate(
                locale,
                "Allow Screen Recording for Runóza. Restart if prompted by macOS.",
              )}
      </Text>
      <Button
        view="outlined-action"
        size="s"
        disabled={pending || (granted && disabled)}
        loading={pending}
        onClick={() => void proceed()}
      >
        {granted
          ? ru
            ? "Продолжить"
            : translate(locale, "Continue")
          : ru
            ? "Открыть настройки"
            : translate(locale, "Open Settings")}
      </Button>
      <Button
        view="flat-secondary"
        size="s"
        disabled={pending}
        onClick={dismiss}
      >
        {ru ? "Скрыть" : translate(locale, "Dismiss")}
      </Button>
    </Flex>
  );
}
