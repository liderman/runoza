import { russianLabels, computer as ruFixture } from "./ru-locales.ts";
import { ComputerResume } from "../../packages/app/src/ComputerResume.tsx";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { FormLocaleContext } from "@runoza/ui";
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
          locale === "ru"
            ? russianLabels["will ask for app access"]
            : "will ask for app access",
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
          locale === "ru" ? russianLabels["Visual access"] : "Visual access",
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
              <FormLocaleContext.Provider value={locale}>
                <ComputerSettings bridge={bridge} locale={locale} />
              </FormLocaleContext.Provider>
            </div>
          </ThemeProvider>,
        );
        const allowed = locale === "ru" ? russianLabels["Allowed"] : "Allowed";
        await screen.findByText(allowed);
        const buttons = screen.getAllByRole("button", {
          name: locale === "ru" ? ruFixture.openSettings : /^Open Settings · /,
        });
        expect(buttons).toHaveLength(2);
        const help = screen.getByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Help for Accessibility"]
              : "Help for Accessibility",
        });
        await user.tab();
        expect(document.activeElement).toBe(help);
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
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const) {
    test(
      "Screen Recording recovery is explicit, scoped and refreshes on focus " +
        locale +
        " " +
        theme,
      async () => {
        let granted = false;
        const user = userEvent.setup();
        const resume = vi.fn(async () => undefined);
        const clearScreenResume = vi.fn(async () => {});
        const openSettings = vi.fn(async () => {});
        const bridge = {
          screenResume: async () => ({ run: "original", granted }),
          clearScreenResume,
          openSettings,
        } as unknown as NonNullable<
          import("@runoza/platform").DesktopBridge["computer"]
        >;
        const view = (run: string, disabled = false) => (
          <ThemeProvider theme={theme}>
            <ComputerResume
              key={run}
              id="chat"
              bridge={bridge}
              locale={locale}
              run={run}
              disabled={disabled}
              resume={resume}
            />
          </ThemeProvider>
        );
        const panel = render(view("other"));
        expect(screen.queryByRole("status")).toBeNull();
        panel.rerender(view("original", true));
        await user.click(
          await screen.findByRole("button", {
            name:
              locale === "ru"
                ? russianLabels["Open Settings"]
                : "Open Settings",
          }),
        );
        expect(openSettings).toHaveBeenCalledWith("screen", locale);
        granted = true;
        await act(async () => {
          window.dispatchEvent(new Event("focus"));
        });
        const proceed = await screen.findByRole("button", {
          name: locale === "ru" ? russianLabels["Continue"] : "Continue",
        });
        await user.click(proceed);
        expect(resume).not.toHaveBeenCalled();
        panel.rerender(view("original"));
        await user.click(proceed);
        expect(resume).toHaveBeenCalledTimes(1);
        expect(clearScreenResume).toHaveBeenCalledWith("chat");
        expect(screen.queryByRole("status")).toBeNull();
      },
    );
  }
