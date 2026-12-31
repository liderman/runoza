import { modelFacts as ruFixture } from "./ru-locales.ts";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "@gravity-ui/uikit";
import { ModelFacts } from "../../packages/app/src/ModelFacts";

for (const theme of ["dark", "light"] as const) {
  test(`model facts distinguish input from output and zero from unknown (${theme})`, () => {
    render(
      <ThemeProvider theme={theme}>
        <ModelFacts
          locale="en"
          reference={{
            source: "https://models.dev/api.json",
            providerId: "openrouter",
            capturedAt: "2026-11-22",
            modalities: { input: ["text", "image"], output: ["text"] },
            cost: { input: 0, cache_read: 0.125 },
          }}
        />
        <ModelFacts locale="ru" />
      </ThemeProvider>,
    );
    expect(screen.getByText("Input types: text, images")).toBeTruthy();
    expect(screen.getByText("Output types: text")).toBeTruthy();
    expect(screen.getByText(/^Input: \$0(?:\.00)?$/)).toBeTruthy();
    expect(screen.getByText("Cache read: $0.125")).toBeTruthy();
    expect(screen.queryByText(/^Output:/)).toBeNull();
    expect(screen.getByText(ruFixture.prices)).toBeTruthy();
  });
}
test("local model facts label reference limits and prioritize reported limits and description", () => {
  const reference = {
    source: "https://models.dev/api.json",
    providerId: "alibaba",
    capturedAt: "2026-12-10",
    match: "model" as const,
    description: "Qwen4 reference description",
    contextLength: 1000000,
    maxOutputTokens: 262144,
  };
  const view = render(<ModelFacts locale="ru" reference={reference} />);
  expect(screen.getByText("Qwen4 reference description")).toBeTruthy();
  expect(screen.getByText(ruFixture.contextLimit)).toBeTruthy();
  expect(screen.getByText(ruFixture.outputLimit)).toBeTruthy();
  expect(screen.queryByText(ruFixture.pricesPattern)).toBeNull();
  view.rerender(
    <ModelFacts
      locale="en"
      reference={reference}
      contextLength={32768}
      maxOutputTokens={4096}
      description="Local provider description"
    />,
  );
  expect(screen.getByText("Context: 32,768")).toBeTruthy();
  expect(screen.getByText("Output limit: 4,096")).toBeTruthy();
  expect(screen.getByText("Local provider description")).toBeTruthy();
  expect(screen.queryByText(/^Reference (context|output limit):/)).toBeNull();
});
