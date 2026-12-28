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

        await user.click(await button(ru ? "Повторить" : "Retry"));
        const toggle = await screen.findByRole("checkbox");
        const save = await button(ru ? "Сохранить" : "Save");
        expect(save.hasAttribute("disabled")).toBe(true);
        expect(toggle.textContent).not.toMatch(/макет|preview/i);
        const help = await button(
          ru ? "Подсказка для «Обход CAPTCHA»" : "Help for CAPTCHA bypass",
        );
        await user.hover(help);
        await screen.findByText(
          ru
            ? /Пользователь может изменить выбор во вкладке/
            : /Users can change this per tab/,
        );
        await user.unhover(help);
        expect((toggle as HTMLInputElement).checked).toBe(false);
        expect(save.hasAttribute("disabled")).toBe(true);
        await user.click(
          screen.getByLabelText(ru ? "Модель для CAPTCHA" : "CAPTCHA model"),
        );
        await user.click(await screen.findByText("Helper · Local"));
        expect(save.hasAttribute("disabled")).toBe(false);
        await user.hover(toggle);
        await user.click(toggle);
        await user.click(save);
        await screen.findByText(
          ru ? "Не удалось сохранить настройки." : "Could not save settings.",
        );
        expect((toggle as HTMLInputElement).checked).toBe(true);
        await user.click(save);
        await screen.findByText(
          ru ? "Настройки сохранены." : "Settings saved.",
        );
        expect(request).toHaveBeenLastCalledWith(
          "/admin/browser-settings",
          "PUT",
          { captchaBypassEnabled: true, captchaModel },
        );
        expect(save.hasAttribute("disabled")).toBe(true);
      },
    );
