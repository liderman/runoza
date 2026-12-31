import { russianLabels, browserSettings as ruFixture } from "./ru-locales.ts";
import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { FormLocaleContext } from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import { BrowserSettingsPanel } from "../../packages/app/src/BrowserSettingsPanel.tsx";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard.tsx";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const)
    test(
      "browser settings retry and persistence " + locale + " " + theme,
      async () => {
        const ru = locale === "ru";
        const user = userEvent.setup();
        const captchaModel = { id: "helper", providerId: "local" };
        const models = [
          { ...captchaModel, name: "Helper", providerName: "Local" },
        ];
        const request = vi
          .fn()
          .mockRejectedValueOnce(new Error())
          .mockResolvedValueOnce({
            captchaBypassEnabled: false,
            captchaModel: null,
            models,
          })
          .mockRejectedValueOnce(new Error())
          .mockResolvedValueOnce({ captchaBypassEnabled: true, captchaModel });
        render(
          <ThemeProvider theme={theme}>
            <FormLocaleContext.Provider value={locale}>
              <NavigationGuard>
                <BrowserSettingsPanel
                  api={{ request } as unknown as IdentityClient}
                  locale={locale}
                />
              </NavigationGuard>
            </FormLocaleContext.Provider>
          </ThemeProvider>,
        );
        const button = (name: string) => screen.findByRole("button", { name });

        await user.click(await button(ru ? russianLabels["Retry"] : "Retry"));
        const toggle = await screen.findByRole("checkbox");
        const save = await button(ru ? russianLabels["Save"] : "Save");
        expect(save.hasAttribute("disabled")).toBe(true);
        expect(toggle.textContent).not.toMatch(ruFixture.previewPattern);
        const help = await button(
          ru
            ? russianLabels["Help for CAPTCHA bypass"]
            : "Help for CAPTCHA bypass",
        );
        await user.hover(help);
        await screen.findByText(
          ru ? ruFixture.accessPattern : /Users can change this per tab/,
        );
        await user.unhover(help);
        expect((toggle as HTMLInputElement).checked).toBe(false);
        expect(save.hasAttribute("disabled")).toBe(true);
        await user.click(
          screen.getByLabelText(
            ru ? russianLabels["CAPTCHA model"] : "CAPTCHA model",
          ),
        );
        await user.click(await screen.findByText("Helper · Local"));
        expect(save.hasAttribute("disabled")).toBe(false);
        await user.hover(toggle);
        await user.click(toggle);
        await user.click(save);
        await screen.findByText(
          ru
            ? russianLabels["Could not save settings."]
            : "Could not save settings.",
        );
        expect((toggle as HTMLInputElement).checked).toBe(true);
        await user.click(save);
        await screen.findByText(
          ru ? russianLabels["Settings saved."] : "Settings saved.",
        );
        expect(request).toHaveBeenLastCalledWith(
          "/admin/browser-settings",
          "PUT",
          { captchaBypassEnabled: true, captchaModel },
        );
        expect(save.hasAttribute("disabled")).toBe(true);
      },
    );
