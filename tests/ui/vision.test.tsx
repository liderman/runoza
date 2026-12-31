import { russianLabels } from "./ru-locales.ts";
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
          dictation_model: "TinyASR",
          dictation_provider_id: "Speech",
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
            dictationProviders: [
              { id: "Speech", name: "LiteLLM", kind: "compatible" },
            ],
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
          ru ? russianLabels["Image analysis model"] : "Image analysis model",
        );
        await user.click(field);
        await user.click(await screen.findByText("Sample · Local"));
        const save = screen.getByRole("button", {
          name: ru ? russianLabels["Save"] : "Save",
        });
        await user.click(save);
        expect(request).toHaveBeenLastCalledWith(
          "/admin/assistant-settings",
          "PUT",
          { ...settings, vision_model: "model", vision_provider_id: "Local" },
        );
        await user.click(field);
        await user.click(
          await screen.findByRole("option", {
            name: ru ? russianLabels["Off"] : "Off",
          }),
        );
        await user.click(save);
        expect(request).toHaveBeenLastCalledWith(
          "/admin/assistant-settings",
          "PUT",
          settings,
        );
      },
    );

test("a missing title model must be replaced even when another provider serves the same ID", async () => {
  const request = vi.fn(async () => ({
    settings: {
      title_mode: "manual",
      title_model: "sample",
      title_provider_id: "old",
      max_agent_steps: 2000,
      max_parallel_runs: 10,
    },
    models: [
      {
        id: "sample",
        providerId: "new",
        name: "Sample",
        providerName: "Local",
      },
    ],
    autoSelected: null,
    selected: null,
  }));
  const user = userEvent.setup();
  render(
    <ThemeProvider theme="dark">
      <NavigationGuard>
        <AssistantSettings
          api={{ request } as unknown as IdentityClient}
          locale="en"
        />
      </NavigationGuard>
    </ThemeProvider>,
  );
  await screen.findByText(/The title model is unavailable/);
  const save = screen.getByRole("button", {
    name: "Save",
  }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  await user.click(screen.getByLabelText("Title model"));
  await user.click(
    await screen.findByRole("option", { name: "Sample · Local" }),
  );
  expect(screen.queryByText(/The title model is unavailable/)).toBeNull();
  expect(save.disabled).toBe(false);
  await user.click(save);
  expect(request).toHaveBeenLastCalledWith(
    "/admin/assistant-settings",
    "PUT",
    expect.objectContaining({
      title_mode: "manual",
      title_model: "sample",
      title_provider_id: "new",
    }),
  );
});
