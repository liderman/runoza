import { test, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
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
      async function options(control: HTMLElement) {
        await user.click(control);
        const id = control.getAttribute("aria-controls");
        expect(id).toBeTruthy();
        return within(document.getElementById(id!)!);
      }
      const creation = await options(gen);
      expect(creation.queryByText("Studio · Router")).toBeNull();
      await user.click(await creation.findByText("Studio · Local"));
      const editing = await options(edit);
      expect(editing.queryByText("Studio · Local")).toBeNull();
      await user.click(await editing.findByText("Studio · Router"));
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
      const reopened = await options(gen);
      await user.click(await reopened.findByText(ru ? "Отключено" : "Off"));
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
        locale="en"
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
  expect(screen.queryByLabelText("API accepts a PNG mask")).toBeNull();
  await user.click(screen.getByLabelText("Instruction editing"));
  await user.click(await screen.findByText("Yes"));
  expect(screen.getByLabelText("API accepts a PNG mask")).toBeTruthy();
  expect(screen.getByLabelText("Maximum input images")).toBeTruthy();
  await user.click(screen.getByText("Reset image settings"));
  expect(screen.queryByLabelText("API accepts a PNG mask")).toBeNull();
});

for (const ru of [true, false])
  test(
    "Mask use is opt-in even when the editor accepts a PNG " + ru,
    async () => {
      const user = userEvent.setup();
      const changed = vi.fn();
      function Demo() {
        const [value, set] = useState<ImageOverride>();
        return (
          <ImageModelSettings
            model={{
              ...base,
              enabled: true,
              metadata: { images: { edit: true, mask: true, api: "openai" } },
              override: {},
              group: "Images",
              reasoning: null,
              reasoningSource: "unknown",
            }}
            locale={ru ? "ru" : "en"}
            value={value}
            onChange={(v) => {
              changed(v);
              set(v);
            }}
          />
        );
      }
      render(
        <ThemeProvider theme={ru ? "dark" : "light"}>
          <Demo />
        </ThemeProvider>,
      );
      await user.click(
        screen.getByText(
          ru ? "Изображения · Редактирование" : "Images · Image editing",
        ),
      );
      const label = ru ? "Использовать маски" : "Use masks";
      const toggle = () => screen.getByLabelText(label) as HTMLInputElement;
      expect(toggle().checked).toBe(false);
      await user.click(toggle());
      expect(changed).toHaveBeenLastCalledWith({ useMasks: true });
      expect(toggle().checked).toBe(true);
      expect(
        screen.getByText(ru ? /Редактор получит маску/ : /The editor receives/),
      ).toBeTruthy();
      await user.click(
        screen.getByLabelText(ru ? "Протокол изображений" : "Image protocol"),
      );
      await user.click(
        await screen.findByRole("option", { name: "OpenRouter Images" }),
      );
      expect(
        screen.getByText(
          ru ? /локально после правки/ : /locally after editing/,
        ),
      ).toBeTruthy();
      expect(
        screen.queryByLabelText(
          ru ? "API принимает PNG-маску" : "API accepts a PNG mask",
        ),
      ).toBeNull();
      await user.click(toggle());
      expect(changed).toHaveBeenLastCalledWith({
        api: "openrouter",
        useMasks: false,
      });
      await user.click(
        screen.getByText(
          ru ? "Сбросить параметры изображений" : "Reset image settings",
        ),
      );
      expect(toggle().checked).toBe(false);
    },
  );
