import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { expect, test, vi } from "vitest";
import { ComputerButton } from "../../packages/app/src/ComputerButton.tsx";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const) {
    test(
      "computer share, stop, hotkey and accessible focus " +
        locale +
        " " +
        theme,
      async () => {
        const user = userEvent.setup();
        let end = () => {};
        let change = (_: import("@runoza/platform").ComputerAccess) => {};
        const bridge = {
          start: vi.fn(async () => ({
            label: "Fixture",
            control: true,
            grant: "test",
            expires: Date.now() + 900000,
          })),
          state: async () => null,
          close: vi.fn(async () => {}),
          onWindow: (cb: typeof change) => {
            change = cb;
            return () => {};
          },
          onClose: (cb: () => void) => {
            end = cb;
            return () => {};
          },
        };
        render(
          <ThemeProvider theme={theme}>
            <div style={{ width: 140 }}>
              <ComputerButton
                bridge={bridge}
                locale={locale}
                id="chat"
                busy={false}
                autoStart={false}
                create={vi.fn()}
                consumed={vi.fn()}
              />
            </div>
          </ThemeProvider>,
        );
        const button = screen.getByRole("button");
        expect(button.title).toContain(
          locale === "ru" ? "запросит доступ" : "will ask for app access",
        );
        await user.hover(button);
        await user.tab();
        expect(document.activeElement).toBe(button);
        await user.keyboard("{Enter}");
        await waitFor(() =>
          expect(bridge.start).toHaveBeenCalledWith("chat", locale),
        );
        expect(button.title).toContain("Fixture");
        expect(button.title).toContain("⌘⇧.");
        act(() =>
          change({
            label: "Editor — Test",
            control: false,
            visual: true,
            count: 2,
            grant: "test",
            expires: Date.now() + 900000,
          }),
        );
        expect(button.title).toContain(
          locale === "ru" ? "Визуальный доступ" : "Visual access",
        );
        expect(button.textContent).toContain("Editor +1");
        expect(button.title).not.toContain("Fixture");
        await user.click(button);
        expect(bridge.close).toHaveBeenCalledOnce();
        await user.click(button);
        act(() => end());
        expect(button.title).not.toContain("Fixture");
      },
    );
  }

import { ComputerSettings } from "../../packages/app/src/ComputerSettings.tsx";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const) {
    test(
      "Mac settings, focus refresh and permission links " +
        locale +
        " " +
        theme,
      async () => {
        const user = userEvent.setup();
        const bridge = {
          permissions: vi.fn(async () => ({
            accessibility: true,
            screen: false,
          })),
          openSettings: vi.fn(async () => {}),
        };
        render(
          <ThemeProvider theme={theme}>
            <div style={{ width: 340 }}>
              <ComputerSettings bridge={bridge} locale={locale} />
            </div>
          </ThemeProvider>,
        );
        const allowed = locale === "ru" ? "Разрешено" : "Allowed";
        await screen.findByText(allowed);
        const buttons = screen.getAllByRole("button");
        await user.tab();
        expect(document.activeElement).toBe(buttons[0]);
        await user.keyboard("{Enter}");
        expect(bridge.openSettings).toHaveBeenCalledWith(
          "accessibility",
          locale,
        );
        await user.hover(buttons[1]!);
        await user.click(buttons[1]!);
        expect(bridge.openSettings).toHaveBeenCalledWith("screen", locale);
        bridge.permissions.mockResolvedValue({
          accessibility: true,
          screen: true,
        });
        window.dispatchEvent(new Event("focus"));
        await waitFor(() =>
          expect(screen.getAllByText(allowed)).toHaveLength(2),
        );
      },
    );
  }
