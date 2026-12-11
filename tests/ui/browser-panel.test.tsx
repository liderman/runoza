import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { expect, test, vi } from "vitest";
import type { DesktopBrowser, DesktopBrowserState } from "@runoza/platform";
import { BrowserPanel } from "../../packages/app/src/BrowserPanel.tsx";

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
    const bridge: DesktopBrowser = {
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
          <BrowserPanel
            bridge={bridge}
            conversationId="chat"
            locale={locale}
            enableAgent
            onClose={vi.fn()}
            onGrant={grant}
          />
        </ThemeProvider>,
      );
      const address = screen.getByRole<HTMLInputElement>("textbox", {
        name: ru ? "Адрес страницы" : "Page address",
      });
      await waitFor(() => expect(address.disabled).toBe(false));
      expect(grant).toHaveBeenLastCalledWith("one-grant");
      expect(bridge.shared).not.toHaveBeenCalled();
      expect(screen.queryByRole("switch")).toBeNull();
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
          name: ru ? "Открыть в системном браузере" : "Open in system browser",
        }),
      );
      expect(openExternal).toHaveBeenCalledWith(
        "tab",
        "https://example.test/result",
      );
      await user.click(
        screen.getByRole("button", { name: ru ? "Новая вкладка" : "New tab" }),
      );
      expect(tabAction).toHaveBeenLastCalledWith("tab", "open", undefined);
      expect(
        screen
          .getByRole("tab", { name: "Second page" })
          .getAttribute("aria-selected"),
      ).toBe("true");
      expect(address.value).toBe(second.url);
      await user.click(screen.getByRole("tab", { name: "First page" }));
      expect(tabAction).toHaveBeenLastCalledWith("tab", "select", "first");
      await user.click(
        screen.getByRole("button", {
          name: ru ? "Закрыть активную вкладку" : "Close active tab",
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
