import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import { AssistantSettings } from "../../packages/app/src/AssistantSettings.tsx";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard.tsx";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["dark", "light"] as const)
    test(
      "Vision admin selection and reset independently of title model " +
        locale +
        " " +
        theme,
      async () => {
        const ru = locale === "ru";
        const user = userEvent.setup();
        const settings = {
          title_mode: "off",
          title_model: null,
          title_provider_id: null,
          max_agent_steps: 600,
          agent_limits: {
            subagentSteps: 300,
            codeMinutes: 60,
            depth: 4,
            children: 32,
            fileMiB: 5120,
            fileCount: 10000,
            webResults: 10,
            webPageChars: 12000,
            webPerMinute: 60,
            visionTokens: 0,
            imageAttempts: 6,
          },
          max_parallel_runs: 10,
          vision_model: null,
          vision_provider_id: null,
        };
        const models = ["Local", "Remote"].map((name) => ({
          name: "Sample",
          id: "model",
          providerName: name,
          providerId: name,
        }));
        const request = vi.fn(
          async (_path: string, _method?: string, body?: object) => ({
            settings: body ?? settings,
            models,
            autoSelected: null,
            selected: null,
          }),
        );
        render(
          <ThemeProvider theme={theme}>
            <NavigationGuard>
              <AssistantSettings
                api={{ request } as unknown as IdentityClient}
                locale={locale}
              />
            </NavigationGuard>
          </ThemeProvider>,
        );
        const field = await screen.findByLabelText(
          ru ? "Модель для распознавания изображений" : "Image analysis model",
        );
        await user.click(field);
        await user.click(await screen.findByText("Sample · Local"));
        const save = screen.getByRole("button", {
          name: ru ? "Сохранить" : "Save",
        });
        await user.click(save);
        expect(request).toHaveBeenLastCalledWith(
          "/admin/assistant-settings",
          "PUT",
          { ...settings, vision_model: "model", vision_provider_id: "Local" },
        );
        await user.click(field);
        await user.click(
          await screen.findByRole("option", { name: ru ? "Отключено" : "Off" }),
        );
        await user.click(save);
        expect(request).toHaveBeenLastCalledWith(
          "/admin/assistant-settings",
          "PUT",
          settings,
        );
      },
    );
