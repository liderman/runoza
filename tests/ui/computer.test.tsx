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
