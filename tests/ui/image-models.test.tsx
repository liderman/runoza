import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import {
  imageProfile,
  defaultLimits,
  type ImageOverride,
} from "@runoza/contracts";
import { useState } from "react";
import { AssistantSettings } from "../../packages/app/src/AssistantSettings.tsx";
import { ImageModelSettings } from "../../packages/app/src/ImageModelSettings.tsx";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard.tsx";
const base = {
  id: "art",
  name: "Studio",
  providerId: "local",
  providerName: "Local",
};
const imageModels = [
  { ...base, images: imageProfile("compatible", { generate: true }) },
  {
    ...base,
    providerId: "or",
    providerName: "Router",
    images: imageProfile("openrouter", { edit: true, maxInputs: 4 }),
  },
];
for (const locale of ["ru", "en"] as const)
  test(
    "Only eligible providers appear in each image selector " + locale,
    async () => {
      const ru = locale === "ru";
      const user = userEvent.setup();
      const settings = {
        title_mode: "off",
        max_agent_steps: 2000,
        agent_limits: defaultLimits,
        max_parallel_runs: 10,
        edit_model: null,
        edit_provider_id: null,
        generation_model: null,
        generation_provider_id: null,
      };
      const request = vi.fn(
        async (_path: string, _method?: string, body?: object) => ({
          settings: body ?? settings,
          models: [],
          imageModels,
          autoSelected: null,
          selected: null,
        }),
      );
      render(
        <ThemeProvider theme={ru ? "dark" : "light"}>
          <NavigationGuard>
            <AssistantSettings
              api={{ request } as unknown as IdentityClient}
              locale={locale}
            />
          </NavigationGuard>
        </ThemeProvider>,
      );
      const gen = await screen.findByLabelText(
        ru ? "Модель для создания изображений" : "Image generation model",
      );
      const edit = screen.getByLabelText(
        ru ? "Модель для редактирования изображений" : "Image editing model",
      );
      await user.click(gen);
      expect(screen.queryByText("Studio · Router")).toBeNull();
      await user.click(await screen.findByText("Studio · Local"));
      await user.click(edit);
      await user.click(await screen.findByText("Studio · Router"));
      const save = screen.getByRole("button", {
        name: ru ? "Сохранить" : "Save",
      });
      await user.click(save);
      expect(request).toHaveBeenLastCalledWith(
        "/admin/assistant-settings",
        "PUT",
        expect.objectContaining({
          generation_model: "art",
          generation_provider_id: "local",
          edit_model: "art",
          edit_provider_id: "or",
        }),
      );
      await user.click(gen);
      await user.click(
        (await screen.findAllByText(ru ? "Отключено" : "Off")).at(-1)!,
      );
      await user.click(save);
      expect(request).toHaveBeenLastCalledWith(
        "/admin/assistant-settings",
        "PUT",
        expect.objectContaining({
          generation_model: null,
          generation_provider_id: null,
          edit_model: "art",
          edit_provider_id: "or",
        }),
      );
    },
  );
test("Explicit editing reveals mask and input count, reset restores the catalog", async () => {
  const user = userEvent.setup();
  function Demo() {
    const [value, set] = useState<ImageOverride>();
    return (
      <ImageModelSettings
        model={{
          ...base,
          enabled: true,
          metadata: { images: { generate: true } },
          override: {},
          group: "Images",
          reasoning: null,
          reasoningSource: "unknown",
        }}
        ru={false}
        value={value}
        onChange={set}
      />
    );
  }
  render(
    <ThemeProvider theme="light">
      <Demo />
    </ThemeProvider>,
  );
  await user.click(screen.getByText("Images · Image generation"));
  expect(screen.queryByLabelText("PNG mask")).toBeNull();
  await user.click(screen.getByLabelText("Instruction editing"));
  await user.click(await screen.findByText("Yes"));
  expect(screen.getByLabelText("PNG mask")).toBeTruthy();
  expect(screen.getByLabelText("Maximum input images")).toBeTruthy();
  await user.click(screen.getByText("Reset image settings"));
  expect(screen.queryByLabelText("PNG mask")).toBeNull();
});
