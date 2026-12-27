import { test, expect, vi } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { AppDataProvider } from "../../packages/app/src/data-client";
import { SkillLibrary } from "../../packages/app/src/SkillLibrary";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard";
const row = {
  id: "a",
  source: "builtin",
  name: "xlsx",
  description: "Edit spreadsheets",
  category: "Office documents",
  author: "Runóza",
  enabled: false,
  pinned: false,
  available: true,
  members: [],
  likes: 3,
  liked: false,
  defaults: { enabled: true, pinned: true, inherited: true },
  versionId: "v",
};
function setup(
  locale: "ru" | "en",
  defaults: boolean,
  theme: "light" | "dark",
) {
  const request = vi.fn(
    async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      if (init?.method === "PUT" || init?.method === "POST")
        return Response.json({ ok: true });
      if (path.includes("versions"))
        return Response.json({ content: "Preview instructions" });
      if (path.includes("directories"))
        return Response.json({ roots: ["/mnt/shared"] });
      return Response.json({
        items: [
          row,
          {
            ...row,
            versionId: undefined,
            id: "b",
            name: "Reports",
            isSet: true,
            description: "Annual review",
            author: "Alice",
            likes: 5,
            members: ["a"],
          },
        ],
      });
    },
  );
  const api = createIdentityClient("http://extensions.test", request);
  render(
    <ThemeProvider theme={theme}>
      <AppDataProvider>
        <NavigationGuard>
          <SkillLibrary api={api} locale={locale} defaults={defaults} />
        </NavigationGuard>
      </AppDataProvider>
    </ThemeProvider>,
  );
  return {
    user: userEvent.setup(),
    request,
    posts: () =>
      request.mock.calls
        .filter(
          ([_, init]) => init?.method === "PUT" || init?.method === "POST",
        )
        .map(([_, init]) => JSON.parse(String(init?.body))),
  };
}
for (const theme of ["light", "dark"] as const)
  for (const locale of ["ru", "en"] as const) {
    test(`${theme}/${locale} catalog search, ranking, likes, installation and preview`, async () => {
      const { user, posts } = setup(locale, false, theme);
      const ru = locale === "ru";
      expect(await screen.findByText("Reports")).toBeTruthy();
      const cards = document.querySelectorAll(".skill-tile");
      expect(cards[0]?.textContent).toContain("Reports");
      await user.click(
        screen.getByRole("button", {
          name: ru ? "Нравится Reports" : "Like Reports",
          pressed: false,
        }),
      );
      await waitFor(() =>
        expect(posts()[0]).toMatchObject({ action: "like", enabled: true }),
      );
      const input = screen.getByRole("textbox", {
        name: ru ? "Поиск по каталогу" : "Search catalog",
      });
      fireEvent.change(input, { target: { value: "alice" } });
      expect(screen.queryByText("xlsx")).toBeNull();
      await user.click(
        screen.getByRole("button", { name: ru ? "Установить" : "Install" }),
      );
      await waitFor(() =>
        expect(posts()[1]).toMatchObject({ action: "install", enabled: true }),
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? "Состав набора" : "View members",
        }),
      );
      const dialog = await screen.findByRole("dialog");
      await user.click(
        within(dialog).getByRole("button", {
          name: ru ? "Инструкции" : "Instructions",
        }),
      );
      expect(await screen.findByText("Preview instructions")).toBeTruthy();
    });
  }
test("Administration uses organizational defaults even with different personal settings", async () => {
  const { user, posts } = setup("en", true, "dark");
  expect(await screen.findByText("/mnt/shared")).toBeTruthy();
  await user.click(
    (await screen.findAllByRole("button", { name: "Unpin" }))[0]!,
  );
  await waitFor(() =>
    expect(posts()[0]).toMatchObject({
      action: "defaults",
      enabled: true,
      pinned: false,
    }),
  );
  expect(screen.queryByRole("button", { name: "Publish skill" })).toBeNull();
});
test("Publishing a skill requires an explicit submit and includes its category", async () => {
  const { user, posts } = setup("en", false, "light");
  await user.click(
    await screen.findByRole("button", { name: "Publish skill" }),
  );
  const dialog = within(await screen.findByRole("dialog"));
  for (const [name, value] of [
    ["Name", "Monthly"],
    ["Description", "Monthly report"],
    ["Category", "Finance"],
    ["Instructions", "Review the period"],
  ] as const) {
    fireEvent.change(dialog.getByRole("textbox", { name }), {
      target: { value },
    });
  }
  expect(posts()).toHaveLength(0);
  await user.click(dialog.getByRole("button", { name: "Publish" }));
  await waitFor(() =>
    expect(posts()[0]).toEqual({
      name: "Monthly",
      description: "Monthly report",
      category: "Finance",
      content: "Review the period",
    }),
  );
});
