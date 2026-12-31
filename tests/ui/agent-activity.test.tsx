import { russianLabels } from "./ru-locales.ts";
import { expect, test } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "@gravity-ui/uikit";
import {
  AgentActivity,
  AgentRoster,
} from "../../packages/app/src/AgentActivity";
import { codeActionTitle } from "../../packages/app/src/CodeActivity";
for (const locale of ["en", "ru"] as const)
  for (const theme of ["dark", "light"] as const)
    test(theme + " " + locale + " child details, parent and trace", () => {
      const action = {
        id: "id",
        tool: "run_skill",
        input: JSON.stringify({
          name: "Ada",
          parent: "Bob",
          task: "Check callers",
        }),
        output: JSON.stringify({
          calls: 2,
          reasoning: "Examining usages",
          answer: "Three callers",
        }),
        status: "completed",
        file_id: null,
        exit_code: null,
      };
      expect(codeActionTitle(action, locale)).toContain("Bob → Ada");
      const view = render(
        <ThemeProvider theme={theme}>
          <AgentRoster actions={[action]} label={(s) => s} />
          <AgentActivity action={action} locale={locale} />
        </ThemeProvider>,
      );
      expect(screen.getByRole("status").textContent).toContain(
        "Bob → Ada · completed",
      );
      expect(screen.getByText("Three callers")).toBeTruthy();
      const toggle = screen.getByRole("button", {
        name: locale === "ru" ? russianLabels["Reasoning"] : "Reasoning",
      });
      fireEvent.click(toggle);
      expect(screen.getByText("Examining usages")).toBeTruthy();
      view.unmount();
    });

test("specialized action titles retain the requesting agent", () => {
  for (const locale of ["en", "ru"] as const) {
    for (const [tool, input] of [
      [
        "mcp_call",
        JSON.stringify({ connection: "demo", tool: "lookup", arguments: {} }),
      ],
      ["execute", "pwd"],
    ] as const) {
      const row = {
        id: "a",
        tool,
        input,
        output: "",
        status: "completed" as const,
        file_id: null,
        exit_code: 0,
      };
      expect(codeActionTitle({ ...row, agent_name: "Ada" }, locale)).toBe(
        "Ada · " + codeActionTitle(row, locale),
      );
    }
  }
});
