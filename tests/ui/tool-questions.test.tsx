import { russianLabels, toolQuestions as ruFixture } from "./ru-locales.ts";
import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { ToolQuestionForm } from "../../packages/app/src/ToolQuestionForm";
for (const theme of ["dark", "light"] as const)
  for (const locale of ["ru", "en"] as const) {
    test(`tool question validates required input and submits once (${locale}/${theme})`, async () => {
      const transport = vi.fn(async () => Response.json({ ok: true })),
        user = userEvent.setup(),
        refresh = vi.fn();
      render(
        <ThemeProvider theme={theme}>
          <ToolQuestionForm
            api={createIdentityClient("http://test.invalid", transport)}
            runId="r"
            locale={locale}
            refresh={refresh}
            question={{
              id: "q",
              actionId: "a",
              server: "Calendar",
              tool: "book",
              message: "Which room?",
              schema: {
                type: "object",
                properties: { room: { type: "string", title: "Room" } },
                required: ["room"],
              },
            }}
          />
        </ThemeProvider>,
      );
      const submit = screen.getByRole("button", {
        name: locale === "ru" ? russianLabels["Send answer"] : "Send answer",
      });
      await user.click(submit);
      expect(transport).not.toHaveBeenCalled();
      await user.type(
        screen.getByRole("textbox", { name: "Room *" }),
        "Studio",
      );
      await user.click(submit);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(transport).toHaveBeenCalledTimes(1);
    });
  }

test("clearing an optional choice omits the prefilled answer and preserves zero", async () => {
  const user = userEvent.setup();
  const answers: unknown[] = [];
  const api = createIdentityClient(
    "http://test.invalid",
    async (_url, options) => {
      answers.push(JSON.parse(String(options?.body)));
      return Response.json({ ok: true });
    },
  );
  render(
    <ThemeProvider>
      <ToolQuestionForm
        api={api}
        runId="r"
        locale="en"
        refresh={() => {}}
        question={{
          id: "q",
          actionId: "a",
          server: "Calendar",
          tool: "book",
          message: "Which options?",
          schema: {
            type: "object",
            properties: {
              guests: { type: "integer", minimum: 0, maximum: 8, default: 0 },
              reminder: { type: "boolean", default: true },
            },
            required: ["guests"],
          },
        }}
      />
    </ThemeProvider>,
  );
  expect(
    screen.getByText("Whole number · at least 0 · at most 8"),
  ).toBeTruthy();
  await user.click(screen.getByRole("button", { name: ruFixture.clear }));
  await user.click(screen.getByRole("button", { name: "Send answer" }));
  expect(answers).toEqual([{ action: "accept", content: { guests: 0 } }]);
});
