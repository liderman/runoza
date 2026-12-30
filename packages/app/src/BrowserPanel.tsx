import type { Language } from "@runoza/ui/language";
import { translate, localize } from "@runoza/ui/language";
import { modelHelp } from "./model-help.ts";
import { FieldHelp } from "@runoza/ui";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRotateRight,
  ArrowUpRightFromSquare,
  Globe,
  Plus,
  Xmark,
} from "@gravity-ui/icons";
import {
  Button,
  Flex,
  Icon,
  Tab,
  TabList,
  Text,
  TextInput,
  Switch,
} from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import type { DesktopBrowser, DesktopBrowserState } from "@runoza/platform";
import { useBypassMap } from "./data-client.tsx";

const copy = localize({
  ru: {
    title: "Браузер",
    settingFailed: "Не удалось изменить настройку CAPTCHA для вкладки.",
    address: "Адрес страницы",
    back: "Назад",
    forward: "Вперёд",
    reload: "Обновить страницу",
    close: "Закрыть браузер",
    open: "Открыть",
    external: "Открыть в системном браузере",
    externalFailed: "Не удалось открыть ссылку в системном браузере.",
    denied: "Сайт отказал в доступе (HTTP 403).",
    limited: "Сайт ограничил частоту запросов (HTTP 429).",
    httpError: "Ответ сайта",
    tabs: "Вкладки браузера",
    newTab: "Новая вкладка",
    closeTab: "Закрыть активную вкладку",
    tabLimit: "Открыто максимальное число вкладок.",
    empty: "Введите адрес страницы.",
    noTabs: "Откройте новую вкладку.",
    unavailable: "Не удалось открыть встроенный браузер.",
    invalid: "Введите адрес HTTP или HTTPS.",
    failed: "Не удалось загрузить страницу.",
  },
  en: {
    title: "Browser",
    settingFailed: "Could not change the CAPTCHA setting for this tab.",
    address: "Page address",
    back: "Back",
    forward: "Forward",
    reload: "Reload page",
    close: "Close browser",
    open: "Go",
    external: "Open in system browser",
    externalFailed: "Could not open the link in the system browser.",
    denied: "The site denied access (HTTP 403).",
    limited: "The site rate-limited the request (HTTP 429).",
    httpError: "Site response",
    tabs: "Browser tabs",
    newTab: "New tab",
    closeTab: "Close active tab",
    tabLimit: "The browser has reached its tab limit.",
    empty: "Enter a page address.",
    noTabs: "Open a new tab.",
    unavailable: "Could not open the embedded browser.",
    invalid: "Enter an HTTP or HTTPS address.",
    failed: "Could not load the page.",
  },
});

export function BrowserPanel({
  bridge,
  conversationId,
  locale,
  onClose,
  onGrant,
  enableAgent,
  api,
}: {
  bridge: DesktopBrowser;
  conversationId: string;
  locale: Language;
  onClose: () => void;
  onGrant: (grant: string | null) => void;
  enableAgent: boolean;
  api?: IdentityClient;
}) {
  const t = copy[locale];
  const bypassMap = useBypassMap();
  const [globalSetting, setGlobalSetting] = useState<boolean>();
  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    void api
      .request<{ captchaBypassEnabled: boolean }>(
        "/browser-settings",
        "GET",
        undefined,
        { signal: controller.signal },
      )
      .then((settings) => {
        if (!controller.signal.aborted)
          setGlobalSetting(settings.captchaBypassEnabled);
      })
      .catch(() => {
        if (!controller.signal.aborted) setGlobalSetting(undefined);
      });
    return () => controller.abort();
  }, [api]);
  const [panel, setPanel] = useState<DesktopBrowserState>();
  const [address, setAddress] = useState("");
  const [error, setError] = useState<keyof typeof t>();
  const viewport = useRef<HTMLDivElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const editing = useRef(false);
  const onGrantRef = useRef(onGrant);
  onGrantRef.current = onGrant;

  useEffect(() => {
    let disposed = false;
    let panelId: string | undefined;
    let activeTabId: string | null | undefined;
    const accept = (state: DesktopBrowserState) => {
      if (disposed || state.id !== panelId) return;
      setPanel(state);
      const switched = state.activeTabId !== activeTabId;
      activeTabId = state.activeTabId;
      if (switched) {
        editing.current = false;
        setError(undefined);
      }
      if (switched || (!editing.current && !state.loading))
        setAddress(state.url);
      onGrantRef.current(state.grantId);
    };
    const unsubscribe = bridge.onState(accept);
    void bridge
      .open(conversationId)
      .then(async (state) => {
        if (disposed) {
          if (!bridge.prepare) void bridge.close(state.id).catch(() => {});
          return;
        }
        panelId = state.id;
        accept(state);
        if (!bridge.prepare && enableAgent && !state.grantId) {
          const granted = await bridge.shared(panelId, true);
          accept(granted);
        }
      })
      .catch(() => {
        if (!disposed) setError("unavailable");
      });
    return () => {
      disposed = true;
      unsubscribe();
      onGrantRef.current(null);
      if (panelId) {
        const parked = bridge.prepare
          ? bridge.bounds(panelId, null)
          : bridge.close(panelId);
        void parked.catch(() => {});
      }
    };
  }, [bridge, conversationId, enableAgent]);

  const panelId = panel?.id;
  const tab = panel?.activeTabId === null ? undefined : panel;
  const activeTabId = panel?.activeTabId;
  const [savingTab, setSavingTab] = useState(false);
  const tabKey = JSON.stringify([conversationId, activeTabId]);
  const enabled = bypassMap.get(tabKey) ?? globalSetting;
  const updateCaptcha = async (value: boolean) => {
    if (!panelId || !activeTabId || !bridge.setCaptcha || savingTab) return;
    setSavingTab(true);
    setError(undefined);
    try {
      await bridge.setCaptcha(panelId, activeTabId, value);
      bypassMap.set(tabKey, value);
    } catch {
      setError("settingFailed");
    } finally {
      setSavingTab(false);
    }
  };
  useEffect(() => {
    if (activeTabId)
      tabList.current
        ?.querySelector('[role="tab"][aria-selected="true"]')
        ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeTabId]);
  const showPage = Boolean(tab?.url || tab?.loading);
  const httpStatus = tab?.httpStatus ?? 0;
  const statusText =
    error || tab?.error
      ? t[error ?? "failed"]
      : httpStatus === 403
        ? t.denied
        : httpStatus === 429
          ? t.limited
          : httpStatus >= 400
            ? `${t.httpError} · HTTP ${httpStatus}`
            : "";
  useEffect(() => {
    const element = viewport.current;
    if (!panelId || !element) return;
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
        void bridge.bounds(panelId, next).catch(() => {});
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
  }, [bridge, panelId]);

  const command = async (
    name: "navigate" | "back" | "forward" | "reload",
    url?: string,
  ) => {
    if (!tab) return;
    setError(undefined);
    try {
      await bridge.userAction(tab.id, name, url, tab.activeTabId ?? undefined);
    } catch (e) {
      setError(
        String(e).includes("BROWSER_URL_INVALID") ? "invalid" : "failed",
      );
    }
  };
  const tabCommand = async (
    command: "open" | "select" | "close",
    tabId?: string,
  ) => {
    if (!panelId || !bridge.tabAction) return;
    setError(undefined);
    try {
      await bridge.tabAction(panelId, command, tabId);
    } catch (e) {
      setError(
        String(e).includes("BROWSER_TAB_LIMIT") ? "tabLimit" : "unavailable",
      );
    }
  };
  const addressUrl = () => {
    const value = address.trim();
    return /^[a-z][a-z+.-]*:\/\//i.test(value) ? value : "https://" + value;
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
            {bridge.openExternal && (
              <Button
                view="flat"
                size="s"
                title={t.external}
                aria-label={t.external}
                disabled={!tab || !address.trim()}
                onClick={async () => {
                  if (!tab) return;
                  setError(undefined);
                  try {
                    await bridge.openExternal?.(tab.id, addressUrl());
                  } catch (e) {
                    setError(
                      String(e).includes("BROWSER_URL_INVALID")
                        ? "invalid"
                        : "externalFailed",
                    );
                  }
                }}
              >
                <Icon data={ArrowUpRightFromSquare} />
              </Button>
            )}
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
        {bridge.tabAction && (
          <Flex alignItems="center" gap="spacing-1" minWidth="0">
            <TabList
              ref={tabList}
              aria-label={t.tabs}
              className="conversation-browser-tabs"
              value={panel?.activeTabId ?? ""}
              onUpdate={(id) => void tabCommand("select", id)}
              contentOverflow="scroll"
            >
              {panel?.tabs?.map((item) => {
                const label = item.title || item.url || t.newTab;
                return (
                  <Tab key={item.id} value={item.id}>
                    <Text
                      ellipsis
                      className="conversation-browser-tab-label"
                      title={label}
                    >
                      {label}
                    </Text>
                  </Tab>
                );
              })}
            </TabList>
            <Button
              view="flat"
              size="s"
              aria-label={t.newTab}
              title={t.newTab}
              disabled={!panelId}
              onClick={() => void tabCommand("open")}
            >
              <Icon data={Plus} />
            </Button>
            <Button
              view="flat"
              size="s"
              aria-label={t.closeTab}
              title={t.closeTab}
              disabled={!panel?.activeTabId}
              onClick={() =>
                void tabCommand("close", panel?.activeTabId ?? undefined)
              }
            >
              <Icon data={Xmark} />
            </Button>
          </Flex>
        )}
        <form
          className="conversation-browser-address"
          onSubmit={(event) => {
            event.preventDefault();
            if (!address.trim()) return;
            editing.current = false;
            void command("navigate", addressUrl());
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
          <FieldHelp
            label={t.address}
            help={
              locale === "ru"
                ? "Введите адрес HTTP или HTTPS без логина и пароля и нажмите Enter. По умолчанию используется HTTPS. Для доступа агента к странице нужен «Код» и новый запрос вне режима плана."
                : translate(
                    locale,
                    "Enter an HTTP or HTTPS address without credentials and press Enter. HTTPS is the default. Agent access requires Code and a new request outside Plan mode.",
                  )
            }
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
        {statusText && (
          <Text role="status" color="danger">
            {statusText}
          </Text>
        )}
        {enabled !== undefined && activeTabId && (
          <Flex alignItems="center" gap="spacing-2">
            <Switch
              checked={enabled}
              disabled={savingTab || !bridge.setCaptcha}
              onUpdate={(value) => void updateCaptcha(value)}
              size="s"
              title={
                !bridge.setCaptcha
                  ? locale === "ru"
                    ? "Обновите приложение для настройки вкладки."
                    : translate(
                        locale,
                        "Update the app to change this tab setting.",
                      )
                  : undefined
              }
            >
              {locale === "ru"
                ? "Обход CAPTCHA"
                : translate(locale, "CAPTCHA bypass")}
            </Switch>
            <FieldHelp
              label={
                locale === "ru"
                  ? "Обход CAPTCHA"
                  : translate(locale, "CAPTCHA bypass")
              }
              help={modelHelp("captchaTab", locale)}
            />
          </Flex>
        )}
      </Flex>
      <div ref={viewport} className="conversation-browser-viewport">
        {!showPage && <Text color="secondary">{tab ? t.empty : t.noTabs}</Text>}
      </div>
    </aside>
  );
}
