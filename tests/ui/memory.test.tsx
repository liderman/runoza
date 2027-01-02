import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryPanel, parseMemoryFile } from "../../packages/app/src/Memory";
import { memoryLabels } from "../../packages/app/src/memory-locales";
test.each(["en", "ru", "es", "pt-br", "zh-cn", "ja", "ar"] as const)(
  "project viewer has read-only controls in %s",
  async (locale) => {
    const t = memoryLabels(locale);
    const request = vi.fn().mockResolvedValue({
      role: "viewer",
      active: true,
      enabled: true,
      items: [
        {
          id: "1",
          version: 1,
          text: "Project decision",
          updated_at: new Date().toISOString(),
        },
      ],
      summary: [],
      next: null,
    });
    render(
      <Provider theme="dark">
        <QueryClientProvider client={new QueryClient()}>
          <div dir={locale === "ar" ? "rtl" : "ltr"}>
            <MemoryPanel
              api={{ request } as unknown as IdentityClient}
              locale={locale}
              project="project"
            />
          </div>
        </QueryClientProvider>
      </Provider>,
    );
    expect(await screen.findByText("Project decision")).toBeTruthy();
    expect(screen.queryByText(t("edit"))).toBeNull();
    expect(screen.queryByText(t("settings"))).toBeNull();
    expect(screen.queryByText(t("forget"))).toBeNull();
    await userEvent.click(screen.getByText(t("summary")));
    expect(await screen.findByText(t("empty"))).toBeTruthy();
  },
);
test("preview accepts portable text and never transfers identity or scope", () => {
  expect(parseMemoryFile("memory.md", "first\n\nsecond")).toHaveLength(2);
  expect(
    parseMemoryFile(
      "memories.json",
      JSON.stringify({
        memories: ["A", { text: "B", pinned: true, project_id: "private" }],
      }),
    ),
  ).toEqual([{ text: "A" }, { text: "B" }]);
  expect(() => parseMemoryFile("memory.html", "<script>")).toThrow();
  expect(
    parseMemoryFile(
      "a.json",
      JSON.stringify({
        format: "runoza-memory",
        version: 1,
        items: [
          {
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            topic: "",
            kind: "fact",
            status: "active",
            pinned: false,
            version: 1,
            versions: [],
            text: "example",
            owner_id: "other",
            project_id: "private",
          },
        ],
      }),
    )[0],
  ).not.toHaveProperty("owner_id");
});

test("owner can save a pinned record with an explicit destination and without sharing account data", async () => {
  const user = userEvent.setup();
  const t = memoryLabels("en");
  const request = vi.fn().mockResolvedValue({
    role: "owner",
    active: true,
    enabled: true,
    items: [],
    summary: [],
    next: null,
  });
  render(
    <Provider theme="light">
      <QueryClientProvider client={new QueryClient()}>
        <MemoryPanel
          api={{ request } as unknown as IdentityClient}
          locale="en"
        />
      </QueryClientProvider>
    </Provider>,
  );
  await user.click(await screen.findByText(t("add")));
  await user.type(
    await screen.findByPlaceholderText(t("records")),
    "Prefer concise explanations",
  );
  await user.click(screen.getByText(t("pin")));
  await user.click(screen.getByRole("button", { name: t("save") }));
  expect(await screen.findByText(t("saved"))).toBeTruthy();
  const saved = request.mock.calls.find((args) => args[2].action === "save")!;
  expect(saved[2].input).toMatchObject({
    text: "Prefer concise explanations",
    pinned: true,
  });
  expect(saved[2].input.project_id).toBeUndefined();
});
