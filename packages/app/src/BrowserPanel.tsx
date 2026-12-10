import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRotateRight,
  Globe,
  Xmark,
} from "@gravity-ui/icons";
import { Button, Flex, Icon, Switch, Text, TextInput } from "@gravity-ui/uikit";
import type { DesktopBrowser, DesktopBrowserState } from "@runoza/platform";

const copy = {
  ru: {
    title: "Браузер",
    address: "Адрес страницы",
    back: "Назад",
    forward: "Вперёд",
    reload: "Обновить страницу",
    close: "Закрыть браузер",
    open: "Открыть",
    share: "Доступ агента к вкладке",
    shareHint:
      "Доступ для запросов, отправленных из этой беседы при открытой вкладке.",
    empty: "Введите адрес или предоставьте агенту доступ к вкладке.",
    unavailable: "Не удалось открыть встроенный браузер.",
    invalid: "Введите адрес HTTP или HTTPS.",
    failed: "Не удалось загрузить страницу.",
  },
  en: {
    title: "Browser",
    address: "Page address",
    back: "Back",
    forward: "Forward",
    reload: "Reload page",
    close: "Close browser",
    open: "Go",
    share: "Share tab with agent",
    shareHint:
      "Applies to requests sent from this conversation while the tab is open.",
    empty: "Enter an address or share the tab with the agent.",
    unavailable: "Could not open the embedded browser.",
    invalid: "Enter an HTTP or HTTPS address.",
    failed: "Could not load the page.",
  },
};

export function BrowserPanel({
  bridge,
  conversationId,
  locale,
  onClose,
  onGrant,
  allowSharing,
}: {
  bridge: DesktopBrowser;
  conversationId: string;
  locale: "ru" | "en";
  onClose: () => void;
  onGrant: (grant: string | null) => void;
  allowSharing: boolean;
}) {
  const t = copy[locale];
  const [tab, setTab] = useState<DesktopBrowserState>();
  const [address, setAddress] = useState("");
  const [error, setError] = useState<keyof typeof t>();
  const [sharing, setSharing] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const editing = useRef(false);
  const onGrantRef = useRef(onGrant);
  onGrantRef.current = onGrant;

  useEffect(() => {
    let disposed = false;
    let tabId: string | undefined;
    const accept = (state: DesktopBrowserState) => {
      if (disposed || state.id !== tabId) return;
      setTab(state);
      if (!editing.current && !state.loading) setAddress(state.url);
      onGrantRef.current(state.grantId);
    };
    const unsubscribe = bridge.onState(accept);
    void bridge
      .open(conversationId)
      .then((state) => {
        if (disposed) {
          void bridge.close(state.id).catch(() => {});
          return;
        }
        tabId = state.id;
        accept(state);
      })
      .catch(() => {
        if (!disposed) setError("unavailable");
      });
    return () => {
      disposed = true;
      unsubscribe();
      onGrantRef.current(null);
      if (tabId) void bridge.close(tabId).catch(() => {});
    };
  }, [bridge, conversationId]);

  const tabId = tab?.id;
  const showPage = Boolean(tab?.url || tab?.loading);
  useEffect(() => {
    const element = viewport.current;
    if (!tabId || !element) return;
    let frame = 0;
    let last = "";
    const sync = () => {
      frame = 0;
      const rect = element.getBoundingClientRect();
      // The native guest is composited above the renderer. Temporarily park it
      // while a modal covers the conversation, keeping the page and history alive.
      const modal = document.querySelector(
        '[role="dialog"][aria-modal="true"]',
      );
      const next =
        !modal && rect.width && rect.height
          ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
          : null;
      const signature = JSON.stringify(next);
      if (last !== signature) {
        last = signature;
        void bridge.bounds(tabId, next).catch(() => {});
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    const portals = new MutationObserver(schedule);
    portals.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal"],
    });
    window.addEventListener("resize", schedule);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      portals.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [bridge, tabId]);

  const command = async (
    name: "navigate" | "back" | "forward" | "reload",
    url?: string,
  ) => {
    if (!tab) return;
    setError(undefined);
    try {
      await bridge.userAction(tab.id, name, url);
    } catch (e) {
      setError(
        String(e).includes("BROWSER_URL_INVALID") ? "invalid" : "failed",
      );
    }
  };
  return (
    <aside className="conversation-browser" aria-label={t.title}>
      <Flex
        direction="column"
        gap="spacing-2"
        className="conversation-browser-toolbar"
      >
        <Flex
          alignItems="center"
          gap="spacing-1"
          justifyContent="space-between"
        >
          <Flex alignItems="center" gap="spacing-2">
            <Icon data={Globe} size={16} />
            <Text variant="subheader-1">{t.title}</Text>
          </Flex>
          <Flex gap="spacing-1">
            <Button
              view="flat"
              size="s"
              title={t.back}
              aria-label={t.back}
              disabled={!tab?.canGoBack}
              onClick={() => void command("back")}
            >
              <Icon data={ArrowLeft} />
            </Button>
            <Button
              view="flat"
              size="s"
              title={t.forward}
              aria-label={t.forward}
              disabled={!tab?.canGoForward}
              onClick={() => void command("forward")}
            >
              <Icon data={ArrowRight} />
            </Button>
            <Button
              view="flat"
              size="s"
              title={t.reload}
              aria-label={t.reload}
              disabled={!tab?.url}
              onClick={() => void command("reload")}
            >
              <Icon data={ArrowRotateRight} />
            </Button>
            <Button
              view="flat"
              size="s"
              title={t.close}
              aria-label={t.close}
              onClick={onClose}
            >
              <Icon data={Xmark} />
            </Button>
          </Flex>
        </Flex>
        <form
          className="conversation-browser-address"
          onSubmit={(event) => {
            event.preventDefault();
            const value = address.trim();
            if (!value) return;
            editing.current = false;
            const hasProtocol = /^[a-z][a-z+.-]*:\/\//i.test(value);
            void command("navigate", hasProtocol ? value : "https://" + value);
          }}
        >
          <TextInput
            hasClear
            value={address}
            disabled={!tab}
            placeholder="https://…"
            controlProps={{ "aria-label": t.address, maxLength: 2048 }}
            onFocus={() => {
              editing.current = true;
            }}
            onBlur={() => {
              editing.current = false;
            }}
            onUpdate={setAddress}
          />
          <Button
            type="submit"
            view="outlined"
            disabled={!tab || !address.trim()}
            loading={tab?.loading}
          >
            {t.open}
          </Button>
        </form>
        <Switch
          checked={Boolean(tab?.grantId)}
          disabled={!tab || sharing || (!allowSharing && !tab.grantId)}
          title={t.shareHint}
          onUpdate={async (checked) => {
            if (!tab) return;
            setSharing(true);
            try {
              const next = await bridge.shared(tab.id, checked);
              setTab(next);
            } catch {
              setError("unavailable");
            } finally {
              setSharing(false);
            }
          }}
        >
          {t.share}
        </Switch>
        {(error || tab?.error) && (
          <Text role="status" color="danger">
            {t[error ?? "failed"]}
          </Text>
        )}
      </Flex>
      <div ref={viewport} className="conversation-browser-viewport">
        {!showPage && <Text color="secondary">{t.empty}</Text>}
      </div>
    </aside>
  );
}
