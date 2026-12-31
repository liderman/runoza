import userEvent from "@testing-library/user-event";
import { test, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { Provider } from "@gravity-ui/uikit";
import type { TMessageContent } from "@gravity-ui/aikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
// Load the chart library during module collection, outside the interaction timeout.
import "../../packages/app/src/Widget";
import { WidgetPart } from "../../packages/app/src/WidgetPart";
import { WidgetContext } from "../../packages/app/src/widget-context";
import type { WidgetMeta } from "@runoza/contracts";
const original: WidgetMeta = {
  key: "012345abcdef",
  family: "012345abcdef",
  version: 1,
  title: "Report",
  messageId: "1",
  summary: "Initial",
  markdown: "Report",
  created: "2026-01-01",
};
const updated = {
  ...original,
  key: "654321fedcba",
  version: 2,
  summary: "Updated",
  messageId: "2",
};
test("questions and publication prepare editable drafts for the visible revision without executing writes", async () => {
  const user = userEvent.setup();
  const writes: string[] = [];
  const api = createIdentityClient(
    "https://example.org",
    async (url, options) => {
      if (options?.method !== "GET") writes.push(String(url));
      const meta = String(url).endsWith(original.key) ? original : updated;
      return Response.json({
        state: {},
        comments: [],
        record: {
          ...meta,
          definition: {
            title: meta.title,
            summary: meta.summary,
            panels: [
              {
                type: "table",
                columns: ["Month", "Orders"],
                rows: [
                  ["February", 120],
                  ["March", meta.version === 1 ? 84 : 96],
                ],
              },
            ],
          },
        },
      });
    },
  );
  const add = vi.fn();
  render(
    <Provider theme="dark" lang="en">
      <WidgetContext.Provider
        value={{
          api,
          locale: "en",
          id: "demo",
          versions: [updated, original],
          add,
          readOnly: false,
        }}
      >
        <WidgetPart
          part={{ type: "runoza-widget", data: original } as TMessageContent}
        />
      </WidgetContext.Provider>
    </Provider>,
  );
  await user.click(await screen.findByText("84", {}, { timeout: 8000 }));
  expect(add).not.toHaveBeenCalled();
  await user.click(screen.getByText("Ask about this"));
  expect(add.mock.calls[0][0]).toMatchObject({
    label: "Report · March · 84",
    version: 1,
    input: { key: original.key, rows: [1], columns: [1] },
  });
  await user.click(screen.getByText("v2"));
  expect(await screen.findByText("96")).toBeTruthy();
  await user.click(screen.getByText("Publish as artifact"));
  expect(add.mock.calls[1][0]).toMatchObject({
    version: 2,
    input: { key: updated.key },
  });
  expect(add.mock.calls[1][1]).toContain("private artifact");
  expect(writes).toEqual([]);
  await user.click(screen.getByLabelText("Expand"));
  expect(screen.getByRole("dialog")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(screen.getByLabelText("Expand"));
});

function panelFixture(panels: unknown[]) {
  const add = vi.fn();
  const api = createIdentityClient("https://example.org", async () =>
    Response.json({
      comments: [],
      state: {},
      record: {
        ...original,
        definition: {
          title: original.title,
          summary: original.summary,
          panels,
        },
      },
    }),
  );
  render(
    <Provider theme="light" lang="en">
      <WidgetContext.Provider
        value={{
          api,
          id: "chat",
          locale: "en",
          readOnly: false,
          versions: [original],
          add,
        }}
      >
        <WidgetPart
          part={{ type: "runoza-widget", data: original } as TMessageContent}
        />
      </WidgetContext.Provider>
    </Provider>,
  );
  return add;
}
test("a form stages an editable action and values with no inert publication option", async () => {
  const user = userEvent.setup();
  const add = panelFixture([
    {
      type: "form",
      action: "Calculate budget",
      fields: [{ type: "number", name: "days", label: "Days", value: 5 }],
    },
  ]);
  await user.click(await screen.findByText("Calculate budget"));
  expect(add).toHaveBeenCalledWith(
    expect.objectContaining({
      input: { key: original.key, panel: 0, values: { days: 5 } },
    }),
    "Calculate budget",
  );
  expect(screen.queryByText("Publish as artifact")).toBeNull();
  await user.click(screen.getByLabelText("Comments"));
  expect(screen.getByText(/Owners and editors can reply/)).toBeTruthy();
  expect(screen.getByPlaceholderText(/project team/)).toBeTruthy();
});
test("multiple selection toggles individual rows and shift selects a range", async () => {
  const user = userEvent.setup();
  const add = panelFixture([
    {
      type: "table",
      columns: ["Month", "Orders"],
      rows: [
        ["January", 1],
        ["February", 2],
        ["March", 3],
        ["April", 4],
      ],
    },
  ]);
  const choose = async (month: string) =>
    user.click(await screen.findByRole("button", { name: month }));
  const verify = async (rows: number[]) => {
    await user.click(screen.getByText("Ask about this"));
    expect(add.mock.calls.at(-1)?.[0].input.rows).toEqual(rows);
  };
  await choose("January");
  await user.keyboard("{Control>}");
  await choose("March");
  await user.keyboard("{/Control}");
  await verify([0, 2]);
  await user.click(screen.getByText("Select multiple"));
  await choose("January");
  await verify([2]);
  await user.keyboard("{Shift>}");
  await choose("January");
  await user.keyboard("{/Shift}");
  await verify([0, 1, 2]);
  await choose("April");
  await verify([0, 1, 2, 3]);
}, 15000);

test("filter and export menus retain content-based width with a narrow trigger", async () => {
  const user = userEvent.setup();
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 10, 40, 28));
  try {
    panelFixture([
      {
        type: "table",
        columns: ["Month", "Orders"],
        rows: [
          ["January", 1],
          ["February", 2],
        ],
      },
    ]);
    for (const [label, option] of [
      ["Filter", "Month · February"],
      ["Export", "Copy for spreadsheet"],
    ]) {
      await user.click(await screen.findByLabelText(label));
      const item = await screen.findByText(option);
      await waitFor(() => {
        const popup = item.closest<HTMLElement>("[data-floating-ui-placement]");
        expect(popup?.style.minWidth).toBeTruthy();
        expect(popup?.style.width).not.toMatch(/^[\d.]+px$/);
      });
      await user.keyboard("{Escape}");
    }
  } finally {
    rect.mockRestore();
  }
});
