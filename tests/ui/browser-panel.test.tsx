import { russianLabels } from "./ru-locales.ts";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { expect, test, vi } from "vitest";
import { useState } from "react";
import type { DesktopBrowser, DesktopBrowserState } from "@runoza/platform";
import { BrowserPanel } from "../../packages/app/src/BrowserPanel.tsx";
import { AppDataProvider } from "../../packages/app/src/data-client.tsx";
import type { IdentityClient } from "@runoza/api-client";

for (const [theme, locale] of [
  ["dark", "ru"],
  ["light", "en"],
] as const) {
  test(`browser panel ${theme}/${locale}: address, automatic access, tab controls and cleanup`, async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const user = userEvent.setup();
    let update: (state: DesktopBrowserState) => void = () => {};
    let state: DesktopBrowserState = {
      id: "tab",
      conversationId: "chat",
      grantId: "one-grant",
      activeTabId: "first",
      tabs: [],
      url: "",
      title: "",
      canGoBack: false,
      canGoForward: false,
      loading: false,
      error: null,
    };
    const first = { ...state, id: "first", title: "First page" };
    const second = {
      ...state,
      id: "second",
      url: "https://second.test/",
      title: "Second page",
    };
    state.tabs = [first];
    const publish = (next: DesktopBrowserState) => {
      state = next;
      update(next);
    };
    const tabAction = vi.fn<NonNullable<DesktopBrowser["tabAction"]>>(
      async (_id, command, tabId) => {
        if (command === "open")
          publish({
            ...state,
            url: second.url,
            activeTabId: "second",
            tabs: [first, second],
          });
        if (command === "select")
          publish({ ...state, url: first.url, activeTabId: tabId });
        if (command === "close")
          publish({
            ...state,
            url: second.url,
            activeTabId: "second",
            tabs: [second],
          });
        return state;
      },
    );
    const park = vi.fn(async () => {});
    const unsubscribe = vi.fn();
    const navigate = vi.fn(async () => {});
    const openExternal = vi.fn(async () => {});
    const grant = vi.fn();
    const setCaptcha = vi.fn(async () => {});
    const bridge: DesktopBrowser = {
      setCaptcha,
      open: async () => state,
      close: async () => {},
      prepare: async () => state.grantId,
      bounds: park,
      tabAction,
      userAction: navigate,
      openExternal,
      onState: (listener) => {
        update = listener;
        return unsubscribe;
      },
      shared: vi.fn(async () => state),
    };
    const ru = locale === "ru";
    try {
      const { unmount } = render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <BrowserPanel
              api={makeApi(true)}
              bridge={bridge}
              conversationId="chat"
              locale={locale}
              enableAgent
              onClose={vi.fn()}
              onGrant={grant}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      const address = screen.getByRole<HTMLInputElement>("textbox", {
        name: ru ? russianLabels["Page address"] : "Page address",
      });
      await waitFor(() => expect(address.disabled).toBe(false));
      expect(grant).toHaveBeenLastCalledWith("one-grant");
      expect(bridge.shared).not.toHaveBeenCalled();
      const toggle = await screen.findByRole<HTMLInputElement>("switch", {
        name: ru ? russianLabels["CAPTCHA bypass"] : "CAPTCHA bypass",
      });
      expect(toggle.checked).toBe(true);
      await user.click(toggle);
      expect(setCaptcha).toHaveBeenCalledWith("tab", "first", false);
      expect(toggle.checked).toBe(false);
      await user.type(address, "example.test{Enter}");
      expect(navigate).toHaveBeenCalledWith(
        "tab",
        "navigate",
        "https://example.test",
        "first",
      );
      act(() =>
        update({
          ...state,
          url: "https://example.test/result",
          canGoBack: true,
          httpStatus: 403,
        }),
      );
      expect(address.value).toBe("https://example.test/result");
      expect(screen.getByRole("status").textContent).toContain("HTTP 403");
      expect(openExternal).not.toHaveBeenCalled();
      await user.click(
        screen.getByRole("button", {
          name: ru
            ? russianLabels["Open in system browser"]
            : "Open in system browser",
        }),
      );
      expect(openExternal).toHaveBeenCalledWith(
        "tab",
        "https://example.test/result",
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["New tab"] : "New tab",
        }),
      );
      expect(tabAction).toHaveBeenLastCalledWith("tab", "open", undefined);
      expect(
        screen
          .getByRole("tab", { name: "Second page" })
          .getAttribute("aria-selected"),
      ).toBe("true");
      expect(address.value).toBe(second.url);
      expect(toggle.checked).toBe(true);
      await user.click(screen.getByRole("tab", { name: "First page" }));
      expect(tabAction).toHaveBeenLastCalledWith("tab", "select", "first");
      expect(toggle.checked).toBe(false);
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Close active tab"] : "Close active tab",
        }),
      );
      expect(tabAction).toHaveBeenLastCalledWith("tab", "close", "first");
      expect(screen.queryByRole("tab", { name: "First page" })).toBeNull();
      unmount();
      expect(park).toHaveBeenLastCalledWith("tab", null);
      expect(unsubscribe).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
}

function makeBridge(): DesktopBrowser {
  const state: DesktopBrowserState = {
    id: "tab",
    conversationId: "chat",
    grantId: "grant",
    activeTabId: "first",
    tabs: [],
    url: "https://example.test",
    title: "Test",
    canGoBack: false,
    canGoForward: false,
    loading: false,
    error: null,
  };
  return {
    open: async () => state,
    setCaptcha: async () => {},
    close: async () => {},
    prepare: async () => state.grantId,
    bounds: async () => {},
    tabAction: undefined,
    userAction: async () => {},
    openExternal: undefined,
    onState: () => () => {},
    shared: async () => state,
  };
}

function makeApi(enabled: boolean): IdentityClient {
  return {
    request: async (path: string) => {
      if (path === "/browser-settings")
        return { captchaBypassEnabled: enabled };
      throw new Error("unexpected: " + path);
    },
  } as unknown as IdentityClient;
}

for (const [theme, locale] of [
  ["dark", "ru"],
  ["light", "en"],
] as const) {
  test(`captcha bypass toggle ${theme}/${locale}: persists per-chat, survives close/reopen, isolated between chats`, async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const user = userEvent.setup();
    const ru = locale === "ru";
    const bridge = makeBridge();
    const api = makeApi(false); // global setting = off

    // Helper: renders BrowserPanel inside a stable provider tree
    const renderPanel = (chatId: string) => (
      <BrowserPanel
        bridge={bridge}
        conversationId={chatId}
        locale={locale}
        enableAgent
        onClose={vi.fn()}
        onGrant={vi.fn()}
        api={api}
      />
    );

    // Wrapper component with internal state to switch children without rerender
    function ChatSwitcher() {
      const [chatId, setChatId] = useState<string | null>("chatA");
      return (
        <AppDataProvider>
          {chatId ? renderPanel(chatId) : null}
          <button data-testid="switch-to-b" onClick={() => setChatId("chatB")}>
            B
          </button>
          <button data-testid="switch-to-a" onClick={() => setChatId("chatA")}>
            A
          </button>
          <button data-testid="close-panel" onClick={() => setChatId(null)}>
            Close
          </button>
        </AppDataProvider>
      );
    }

    try {
      render(
        <ThemeProvider theme={theme}>
          <ChatSwitcher />
        </ThemeProvider>,
      );

      const address = screen.getByRole<HTMLInputElement>("textbox", {
        name: ru ? russianLabels["Page address"] : "Page address",
      });
      await waitFor(() => expect(address.disabled).toBe(false));

      // Wait for API to load — switch appears once globalSetting is defined
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(false);

      // Turn on the toggle for chatA
      await user.click(screen.getByRole<HTMLInputElement>("switch"));
      await waitFor(() =>
        expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true),
      );

      // Close panel
      await user.click(screen.getByTestId("close-panel"));
      expect(screen.queryAllByRole("switch").length).toBe(0);

      // Re-open chatA — should remember "on" via bypassMap
      await user.click(screen.getByTestId("switch-to-a"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true);

      // Switch to chatB — should show global default (false)
      await user.click(screen.getByTestId("switch-to-b"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(false);

      // Switch back to chatA — should still be "on"
      await user.click(screen.getByTestId("switch-to-a"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test(`captcha bypass toggle ${theme}/${locale}: resets on user switch (new AppDataProvider)`, async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const user = userEvent.setup();
    const bridge = makeBridge();
    const api = makeApi(false);

    try {
      // User 1 session
      const { unmount } = render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <BrowserPanel
              bridge={bridge}
              conversationId="chatX"
              locale={locale}
              enableAgent
              onClose={vi.fn()}
              onGrant={vi.fn()}
              api={api}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );

      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      // Turn on for chatX
      await user.click(screen.getByRole<HTMLInputElement>("switch"));
      await waitFor(() =>
        expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true),
      );

      // User switch — unmount entire provider, create new one
      unmount();

      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <BrowserPanel
              bridge={bridge}
              conversationId="chatX"
              locale={locale}
              enableAgent
              onClose={vi.fn()}
              onGrant={vi.fn()}
              api={api}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );

      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      // Should be reset to global default (false)
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
}

for (const [theme, locale] of [
  ["dark", "ru"],
  ["light", "en"],
] as const) {
  test(`captcha bypass toggle ${theme}/${locale}: global on, explicit off in chat A, survives close/reopen and A→B→A`, async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const user = userEvent.setup();
    const ru = locale === "ru";
    const bridge = makeBridge();
    const api = makeApi(true); // global setting = ON

    // Helper: renders BrowserPanel inside a stable provider tree
    const renderPanel = (chatId: string) => (
      <BrowserPanel
        bridge={bridge}
        conversationId={chatId}
        locale={locale}
        enableAgent
        onClose={vi.fn()}
        onGrant={vi.fn()}
        api={api}
      />
    );

    // Wrapper component with internal state to switch children without rerender
    function ChatSwitcher() {
      const [chatId, setChatId] = useState<string | null>("chatA");
      return (
        <AppDataProvider>
          {chatId ? renderPanel(chatId) : null}
          <button data-testid="switch-to-b" onClick={() => setChatId("chatB")}>
            B
          </button>
          <button data-testid="switch-to-a" onClick={() => setChatId("chatA")}>
            A
          </button>
          <button data-testid="close-panel" onClick={() => setChatId(null)}>
            Close
          </button>
        </AppDataProvider>
      );
    }

    try {
      render(
        <ThemeProvider theme={theme}>
          <ChatSwitcher />
        </ThemeProvider>,
      );

      const address = screen.getByRole<HTMLInputElement>("textbox", {
        name: ru ? russianLabels["Page address"] : "Page address",
      });
      await waitFor(() => expect(address.disabled).toBe(false));

      // Wait for API to load — switch appears, global is ON
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true);

      // Turn OFF the toggle for chatA (explicit override)
      await user.click(screen.getByRole<HTMLInputElement>("switch"));
      await waitFor(() =>
        expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(
          false,
        ),
      );

      // Close panel
      await user.click(screen.getByTestId("close-panel"));
      expect(screen.queryAllByRole("switch").length).toBe(0);

      // Re-open chatA — should remember explicit "off" via bypassMap
      await user.click(screen.getByTestId("switch-to-a"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(false);

      // Switch to chatB — should show global default (ON), no explicit override
      await user.click(screen.getByTestId("switch-to-b"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(true);

      // Switch back to chatA — should still be explicit "off"
      await user.click(screen.getByTestId("switch-to-a"));
      await waitFor(() =>
        expect(screen.queryAllByRole("switch").length).toBe(1),
      );
      expect(screen.getByRole<HTMLInputElement>("switch").checked).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
}
