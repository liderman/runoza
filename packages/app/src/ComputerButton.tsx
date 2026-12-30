import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Display, DisplayPulse } from "@gravity-ui/icons";
import { Button, Icon, Text } from "@gravity-ui/uikit";
import type { ComputerAccess, DesktopBridge } from "@runoza/platform";
import { useEffect, useRef, useState } from "react";

type Props = {
  bridge: NonNullable<DesktopBridge["computer"]>;
  locale: Language;
  id: string | null;
  busy: boolean;
  create: () => void;
  autoStart: boolean;
  consumed: () => void;
};
export function ComputerButton({
  bridge,
  locale,
  id,
  busy,
  create,
  autoStart,
  consumed,
}: Props) {
  const [access, setAccess] = useState<ComputerAccess | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const starting = useRef(false);
  const ru = locale === "ru";
  async function start() {
    if (!id) return create();
    if (starting.current) return;
    starting.current = true;
    setError(false);
    setPending(true);
    try {
      setAccess(await bridge.start(id, locale));
    } catch {
      setError(true);
    } finally {
      starting.current = false;
      setPending(false);
    }
  }
  useEffect(() => {
    let live = true;
    setAccess(null);
    if (id)
      void bridge
        .state(id)
        .then((value) => {
          if (live && !starting.current) setAccess(value);
        })
        .catch(() => {});
    const updates = bridge.onWindow?.((value) => setAccess(value));
    const unsubscribe = bridge.onClose(() => {
      live = false;
      setAccess(null);
    });
    return () => {
      live = false;
      unsubscribe();
      updates?.();
    };
  }, [bridge, id]);
  useEffect(() => {
    if (autoStart && id) {
      consumed();
      void start();
    }
  }, [autoStart, id]);
  const name = ru
    ? "Управление компьютером"
    : translate(locale, "Computer use");
  const mode = access?.control
    ? ru
      ? "Управление"
      : translate(locale, "Control")
    : ru
      ? "Просмотр"
      : translate(locale, "View");
  const stop = ru ? "Отключить доступ" : translate(locale, "Stop sharing");
  const hint = access
    ? [
        mode,
        access.label,
        access.visual
          ? ru
            ? "Визуальный доступ"
            : translate(locale, "Visual access")
          : ru
            ? "Снимки по запросу"
            : translate(locale, "Screenshots on request"),
        (ru ? "До " : translate(locale, "Until ")) +
          new Date(access.expires).toLocaleTimeString(locale, {
            hour: "2-digit",
            minute: "2-digit",
          }),
        stop + " · ⌘⇧.",
      ].join(" · ")
    : error
      ? ru
        ? "Не удалось подключить окно. Проверьте универсальный доступ и сочетание ⌘⇧."
        : translate(
            locale,
            "Cannot share window. Check Accessibility and the ⌘⇧. shortcut.",
          )
      : ru
        ? "Агент запросит доступ при необходимости. Нажмите, чтобы выбрать окна заранее на 15 минут. По умолчанию доступен только просмотр."
        : translate(
            locale,
            "The agent will ask for app access when needed. Click to share windows in advance for 15 minutes. View only by default.",
          );
  return (
    <Button
      view={error ? "outlined-danger" : "flat"}
      selected={!!access}
      loading={pending}
      disabled={!access && busy}
      aria-label={access ? stop + " · " + access.label : name}
      title={hint}
      onClick={() => {
        if (access)
          void bridge
            .close()
            .then(() => setAccess(null))
            .catch(() => setError(true));
        else void start();
      }}
    >
      <Icon data={access ? DisplayPulse : Display} />
      {access && (
        <Text variant="caption-2">
          {mode} · {access.label.split(" — ")[0].slice(0, 16)}
          {(access.count ?? 0) > 1 ? " +" + (access.count! - 1) : ""} ×
        </Text>
      )}
      {error && !access && (
        <Text variant="caption-2">
          {ru ? "Нет доступа" : translate(locale, "Unavailable")}
        </Text>
      )}
    </Button>
  );
}
