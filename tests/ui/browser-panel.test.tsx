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
  test(`browser panel ${theme}/${locale}: address, live sharing and cleanup`, async () => {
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
      grantId: null,
      url: "",
      title: "",
      canGoBack: false,
      canGoForward: false,
      loading: false,
      error: null,
    };
    const close = vi.fn(async () => {});
    const unsubscribe = vi.fn();
    const navigate = vi.fn(async () => {});
    const grant = vi.fn();
    const bridge: DesktopBrowser = {
      open: async () => state,
      close,
      bounds: async () => {},
      userAction: navigate,
      onState: (listener) => {
        update = listener;
        return unsubscribe;
      },
      shared: async (_id, enabled) => {
        state = { ...state, grantId: enabled ? "one-grant" : null };
        update(state);
        return state;
      },
    };
    const ru = locale === "ru";
    try {
      const { unmount } = render(
        <ThemeProvider theme={theme}>
          <BrowserPanel
            bridge={bridge}
            conversationId="chat"
            locale={locale}
            allowSharing
            onClose={vi.fn()}
            onGrant={grant}
          />
        </ThemeProvider>,
      );
      const address = screen.getByRole<HTMLInputElement>("textbox", {
        name: ru ? "Адрес страницы" : "Page address",
      });
      await waitFor(() => expect(address.disabled).toBe(false));
      expect(grant).toHaveBeenLastCalledWith(null);
      await user.type(address, "example.test{Enter}");
      expect(navigate).toHaveBeenCalledWith(
        "tab",
        "navigate",
        "https://example.test",
      );
      act(() =>
        update({
          ...state,
          url: "https://example.test/result",
          canGoBack: true,
        }),
      );
      expect(address.value).toBe("https://example.test/result");
      const toggle = screen.getByRole("switch", {
        name: ru ? "Доступ агента к вкладке" : "Share tab with agent",
      });
      await user.click(toggle);
      await waitFor(() => expect(grant).toHaveBeenLastCalledWith("one-grant"));
      await user.click(toggle);
      await waitFor(() => expect(grant).toHaveBeenLastCalledWith(null));
      unmount();
      expect(close).toHaveBeenCalledWith("tab");
      expect(unsubscribe).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
}
