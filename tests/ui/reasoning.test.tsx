import { russianLabels, reasoning as ruFixture } from "./ru-locales.ts";
import { FormLocaleContext } from "@runoza/ui";
import { useState } from "react";
import { afterEach, beforeEach, test, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import type { ModelChoice } from "@runoza/contracts";
import { ComposerModelPicker } from "../../packages/app/src/ComposerModelPicker";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const models: ModelChoice[] = [
  {
    id: "gpt-5.5",
    name: "GPT 5.5",
    providerId: "provider",
    providerName: "Provider",
    group: "OpenAI",
    reasoning: {
      transport: "reasoning_effort",
      levels: ["low", "medium", "high"],
      defaultLevel: "medium",
    },
  },
  {
    id: "vision-without-effort",
    name: "Vision",
    providerId: "local",
    providerName: "Local",
    group: "Other",
    reasoning: null,
  },
];

function Picker({ locale }: { locale: "en" | "ru" }) {
  const [model, setModel] = useState(models[0]!);
  const [effort, setEffort] = useState("default");
  return (
    <ComposerModelPicker
      models={models}
      selectedModel={model}
      reasoning={effort}
      locale={locale}
      disabled={false}
      onModel={(next) => {
        setModel(next);
        setEffort("default");
      }}
      onReasoning={setEffort}
    />
  );
}
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: the picker keeps effort and model selection in one keyboard flow`, async () => {
      const ru = locale === "ru";
      render(
        <ThemeProvider theme={theme}>
          <div style={{ maxWidth: 375 }}>
            <FormLocaleContext.Provider value={locale}>
              <Picker locale={locale} />
            </FormLocaleContext.Provider>
          </div>
        </ThemeProvider>,
      );
      const user = userEvent.setup();
      const trigger = screen.getByRole("button", {
        name: ru
          ? russianLabels["Model: GPT 5.5, medium"]
          : "Model: GPT 5.5, medium",
      });
      await user.tab();
      expect(document.activeElement).toBe(trigger);
      await user.keyboard("{Enter}");
      const filter = screen.getByRole("combobox", {
        name: ru ? russianLabels["Find a model…"] : "Find a model…",
      });
      await waitFor(() => expect(document.activeElement).toBe(filter));
      const slider = screen.getByRole("slider", {
        name: ru
          ? russianLabels["Reasoning effort Medium"]
          : "Reasoning effort Medium",
      });
      for (const name of ru
        ? [ruFixture.modelHelp, ruFixture.effortHelp]
        : ["Help for Model", "Help for Reasoning effort"]) {
        await user.tab();
        expect(document.activeElement).toBe(
          screen.getByRole("button", { name }),
        );
      }
      await user.tab();
      expect(document.activeElement).toBe(slider);
      fireEvent.input(slider, { target: { value: "2" } });
      expect(slider.getAttribute("aria-valuetext")).toBe(
        ru ? russianLabels["High"] : "High",
      );
      expect(trigger.getAttribute("aria-label")).toBe(
        ru ? russianLabels["Model: GPT 5.5, medium"] : "Model: GPT 5.5, medium",
      );
      fireEvent.change(slider);
      expect(trigger.getAttribute("aria-label")).toBe(
        ru ? russianLabels["Model: GPT 5.5, high"] : "Model: GPT 5.5, high",
      );
      expect(
        screen.getByRole("dialog").querySelector(".reasoning-slider-rail--max"),
      ).toBeTruthy();
      fireEvent.input(slider, { target: { value: "0" } });
      fireEvent.change(slider);
      expect(trigger.getAttribute("aria-label")).toBe(
        ru ? russianLabels["Model: GPT 5.5, low"] : "Model: GPT 5.5, low",
      );
      expect(
        screen
          .getByRole("dialog")
          .querySelector(".reasoning-slider-rail[data-min='true']"),
      ).toBeTruthy();

      await user.click(screen.getByRole("button", { name: "Local" }));
      expect(screen.queryByRole("option", { name: /GPT 5.5/ })).toBeNull();
      await user.click(filter);
      await user.type(filter, "WITHOUT-EFFORT");
      await user.keyboard("{ArrowDown}{Enter}");
      expect(trigger.getAttribute("aria-label")).toBe(
        ru ? russianLabels["Model: Vision"] : "Model: Vision",
      );
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      expect(screen.queryByRole("slider")).toBeNull();
      await user.keyboard("{Escape}");
      await waitFor(() =>
        expect(trigger.getAttribute("aria-expanded")).toBe("false"),
      );
      await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
  }

test("provider auto remains distinct when no default effort is reported", async () => {
  const user = userEvent.setup();
  render(
    <ThemeProvider theme="light">
      <ComposerModelPicker
        models={models}
        selectedModel={{
          ...models[0]!,
          reasoning: { transport: "reasoning_effort", levels: ["low", "high"] },
        }}
        locale="en"
        reasoning="default"
        disabled={false}
        onModel={() => {}}
        onReasoning={() => {}}
      />
    </ThemeProvider>,
  );
  await user.click(
    screen.getByRole("button", { name: "Model: GPT 5.5, auto" }),
  );
  const slider = screen.getByRole<HTMLInputElement>("slider", {
    name: "Reasoning effort Auto",
  });
  expect(slider.value).toBe("0");
  expect(slider.max).toBe("2");
});
