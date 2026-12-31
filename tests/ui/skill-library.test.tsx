import { russianLabels, skillLibrary as ruFixture } from "./ru-locales.ts";
import { zipSync, strToU8 } from "fflate";
import { ExtensionsHub } from "../../packages/app/src/ExtensionsHub";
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
  sets = true,
  hub = false,
) {
  const request = vi.fn(
    async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url);
      if (path.endsWith("/files"))
        return Response.json({
          id: "uploaded-" + JSON.parse(String(init?.body)).name,
        });
      if (init?.method === "PUT" || init?.method === "POST")
        return Response.json({ ok: true });
      if (path.includes("versions"))
        return Response.json({
          content:
            "**Preview instructions** [Read code](./scripts/read.py) ![ignore](https://example.test/hidden.png)",
          manifest: {
            allowedTools: ["execute"],
            metadata: { project: "Test team" },
          },
          files: [{ path: "scripts/read.py", size: 81 }],
        });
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
          {hub ? (
            <ExtensionsHub
              api={api}
              locale={locale}
              userId="demo"
              admin={false}
            />
          ) : (
            <SkillLibrary
              api={api}
              locale={locale}
              defaults={defaults}
              sets={sets}
            />
          )}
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
          ([_, init]) =>
            typeof init?.body === "string" &&
            (init?.method === "PUT" || init?.method === "POST"),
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
      expect(cards).toHaveLength(1);
      expect(cards[0]?.textContent).toContain("Reports");
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Like Reports"] : "Like Reports",
          pressed: false,
        }),
      );
      await waitFor(() =>
        expect(posts()[0]).toMatchObject({ action: "like", enabled: true }),
      );
      const input = screen.getByRole("textbox", {
        name: ru ? russianLabels["Search catalog"] : "Search catalog",
      });
      fireEvent.change(input, { target: { value: "alice" } });
      expect(screen.queryByText("xlsx")).toBeNull();
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Install"] : "Install",
        }),
      );
      await waitFor(() =>
        expect(posts()[1]).toMatchObject({ action: "install", enabled: true }),
      );
      await user.click(
        screen.getByRole("button", {
          name: "Reports",
        }),
      );
      const dialog = await screen.findByRole("dialog");
      await user.click(
        within(dialog).getByRole("button", {
          name: "xlsx",
        }),
      );
      expect((await screen.findByText("Preview instructions")).tagName).toBe(
        "STRONG",
      );
      expect(screen.getByText("execute")).toBeTruthy();
      expect(screen.getByText("Test team")).toBeTruthy();
      expect(
        screen
          .getByRole("link", { name: "scripts/read.py" })
          .getAttribute("href"),
      ).toContain("scripts%2Fread.py");
      expect(
        screen.getByRole("link", { name: "Read code" }).getAttribute("href"),
      ).toContain("/skills/versions/v/resource?path=scripts%2Fread.py");
      expect(screen.queryByRole("img", { name: "ignore" })).toBeNull();
      const details = within(screen.getByRole("dialog"));
      await user.click(details.getByRole("button", { name: "Reports" }));
      expect(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: ru ? russianLabels["Like Reports"] : "Like Reports",
        }),
      ).toBeTruthy();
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
test("Extensions separates skill cards from sets and keeps version history", async () => {
  const { user } = setup("ru", false, "light", false, true);
  expect(await screen.findByText("xlsx")).toBeTruthy();
  expect(screen.queryByText("Reports")).toBeNull();
  expect(screen.getByRole("tab", { name: ruFixture.skills })).toBeTruthy();
  expect(screen.getByRole("tab", { name: ruFixture.versions })).toBeTruthy();
  await user.click(screen.getByRole("tab", { name: ruFixture.sets }));
  expect(await screen.findByText("Reports")).toBeTruthy();
  expect(screen.queryByText("xlsx")).toBeNull();
});
test("Set description accepts Markdown and searching the inline list preserves selections", async () => {
  const { user, posts } = setup("en", false, "dark");
  await user.click(await screen.findByRole("button", { name: "Create set" }));
  const d = within(screen.getByRole("dialog"));
  fireEvent.change(d.getByRole("textbox", { name: "Name" }), {
    target: { value: "Summary" },
  });
  const description = "## Review\n\n**Annual** report";
  fireEvent.change(d.getByRole("textbox", { name: "Description" }), {
    target: { value: description },
  });
  await user.click(d.getByText("Preview description"));
  expect((await d.findByText("Annual")).tagName).toBe("STRONG");
  await user.click(d.getByRole("checkbox", { name: /xlsx/ }));
  fireEvent.change(d.getByRole("textbox", { name: "Search skills" }), {
    target: { value: "absent" },
  });
  expect(d.queryByRole("checkbox")).toBeNull();
  expect(d.queryByRole("textbox", { name: "Category" })).toBeNull();
  await user.click(d.getByRole("button", { name: "Publish" }));
  await waitFor(() =>
    expect(posts()[0]).toEqual({
      name: "Summary",
      description,
      category: "General",
      members: ["a"],
    }),
  );
});
const manifest =
  "---\nname: monthly\ndescription: Check a report\nmetadata:\n  author: Analysis team\ncategory: Finance\nallowed-tools: execute read_file\n---\n**Check totals**";
function upload(name: string, bytes: Uint8Array, path = name) {
  const file = new File([Uint8Array.from(bytes)], name);
  Object.defineProperties(file, {
    webkitRelativePath: { value: path },
    arrayBuffer: { value: async () => Uint8Array.from(bytes).buffer },
  });
  return file;
}
for (const mode of ["ZIP", "Choose files", "Choose folder"]) {
  test(
    mode + " previews a package before uploading and publishes all files",
    async () => {
      const { user, posts } = setup("en", false, "light", false);
      await user.click(
        await screen.findByRole("button", { name: "Publish skill" }),
      );
      const d = within(screen.getByRole("dialog"));
      const input = d.getByLabelText(mode, { selector: "input" });
      const flat = mode === "Choose files";
      const path = flat ? "total.py" : "scripts/total.py";
      const data = {
        "monthly/SKILL.md": strToU8(manifest),
        "monthly/scripts/total.py": strToU8("print(42)"),
      };
      const files =
        mode === "ZIP"
          ? [upload("package.zip", zipSync(data))]
          : Object.entries(data).map(([p, b]) => {
              const name = p.split("/").at(-1)!;
              return upload(name, b, flat ? name : p);
            });
      fireEvent.change(input, { target: { files } });
      expect(await d.findByText("monthly")).toBeTruthy();
      expect(d.getByText("Check totals")).toBeTruthy();
      expect(d.getByText("Analysis team")).toBeTruthy();
      expect(d.getByText("execute")).toBeTruthy();
      expect(d.getByText(path)).toBeTruthy();
      expect(posts()).toHaveLength(0);
      await user.click(d.getByRole("button", { name: "Publish" }));
      await waitFor(() =>
        expect(posts().at(-1)).toMatchObject({
          visibility: "organization",
          category: "Finance",
          files: [
            { path: "SKILL.md", fileId: "uploaded-SKILL.md" },
            { path, fileId: "uploaded-total.py" },
          ],
        }),
      );
    },
  );
}
test("Malformed package cannot be published", async () => {
  const { user, posts } = setup("en", false, "light", false);
  await user.click(
    await screen.findByRole("button", { name: "Publish skill" }),
  );
  const d = within(screen.getByRole("dialog"));
  fireEvent.change(d.getByLabelText("Choose files", { selector: "input" }), {
    target: { files: [upload("SKILL.md", strToU8("no header"))] },
  });
  expect(await d.findByText(/Check SKILL.md/)).toBeTruthy();
  expect(
    d.getByRole("button", { name: "Publish" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(posts()).toHaveLength(0);
});
