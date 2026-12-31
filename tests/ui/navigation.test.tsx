import { russianLabels } from "./ru-locales.ts";
import { useState } from "react";
import { describe, test, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import {
  NavigationGuard,
  UnsavedDialog,
  useDirtyGuard,
  useNavigationGuard,
} from "../../packages/app/src/NavigationGuard";
function Form() {
  const [value, setValue] = useState("");
  const [page, setPage] = useState("form");
  useDirtyGuard(value !== "", () => setValue(""));
  const guard = useNavigationGuard();
  return (
    <>
      <input
        aria-label="Draft"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button onClick={() => guard.navigate(() => setPage("destination"))}>
        Navigate
      </button>
      <button onClick={() => setValue("")}>Cancel draft</button>
      <output aria-label="Page">{page}</output>
    </>
  );
}
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    describe(`${theme}/${locale}: unsaved changes`, () => {
      const mount = () =>
        render(
          <ThemeProvider theme={theme}>
            <NavigationGuard>
              <Form />
              <UnsavedDialog locale={locale} />
            </NavigationGuard>
          </ThemeProvider>,
        );
      test("clean form navigates without a warning", async () => {
        mount();
        const user = userEvent.setup();
        await user.click(
          await screen.findByRole("button", { name: "Navigate" }),
        );
        expect(screen.getByLabelText("Page").textContent).toBe("destination");
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      test("keep editing preserves draft; discard resumes the requested navigation", async () => {
        mount();
        const user = userEvent.setup();
        await user.type(screen.getByLabelText("Draft"), "unsaved text");
        await user.click(
          await screen.findByRole("button", { name: "Navigate" }),
        );
        expect(screen.getByLabelText("Page").textContent).toBe("form");
        await user.click(
          await screen.findByRole("button", {
            name:
              locale === "ru" ? russianLabels["Keep editing"] : "Keep editing",
          }),
        );
        expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe(
          "unsaved text",
        );
        await user.click(
          await screen.findByRole("button", { name: "Navigate" }),
        );
        await user.click(
          await screen.findByRole("button", {
            name:
              locale === "ru"
                ? russianLabels["Discard changes"]
                : "Discard changes",
          }),
        );
        await waitFor(() =>
          expect(screen.getByLabelText("Page").textContent).toBe("destination"),
        );
        expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe(
          "",
        );
      });
      test("cancelling a draft clears the guard", async () => {
        mount();
        const user = userEvent.setup();
        await user.type(screen.getByLabelText("Draft"), "cancelled text");
        await user.click(screen.getByRole("button", { name: "Cancel draft" }));
        await user.click(
          await screen.findByRole("button", { name: "Navigate" }),
        );
        expect(screen.getByLabelText("Page").textContent).toBe("destination");
        expect(screen.queryByRole("dialog")).toBeNull();
      });
    });
  }

test("closing personal files and opening a clean project never trips the route guard", async () => {
  const { Resources } = await import("../../packages/app/src/Resources");
  const { AppDataProvider } = await import(
    "../../packages/app/src/data-client"
  );
  const { createIdentityClient } = await import(
    "../../packages/api-client/src/index"
  );
  const { useNavigationGuard } = await import(
    "../../packages/app/src/NavigationGuard"
  );
  const user = userEvent.setup();
  const project = {
    id: "project",
    name: "Fixture project",
    instructions: "Saved instructions",
    owner_id: "owner",
    role: "owner",
  };
  const api = createIdentityClient(
    "http://project-fixture.test",
    async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/projects"))
        return Response.json({ projects: [project] });
      if (path.endsWith("/members")) return Response.json({ members: [] });
      if (path.endsWith("/files")) return Response.json({ files: [] });
      if (path.endsWith("/collections"))
        return Response.json({ collections: [] });
      return Response.json({ flags: {} });
    },
  );
  const opened: string[] = [];
  function Editor() {
    const guard = useNavigationGuard();
    return (
      <Resources
        api={api}
        locale="en"
        onExpired={() => {}}
        onCurrentProject={(id) => {
          if (id) guard.navigate(() => opened.push(id));
        }}
      />
    );
  }
  render(
    <ThemeProvider theme="light">
      <AppDataProvider>
        <NavigationGuard>
          <Editor />
          <UnsavedDialog locale="en" />
        </NavigationGuard>
      </AppDataProvider>
    </ThemeProvider>,
  );
  await user.click(
    await screen.findByRole("button", { name: "Personal files" }),
  );
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  await user.click(await screen.findByRole("button", { name: "Open project" }));
  await waitFor(() => expect(opened).toEqual(["project"]));
  expect(screen.queryByText("Unsaved changes")).toBeNull();
  await user.click(screen.getByRole("tab", { name: "Instructions" }));
  await user.type(
    screen.getByRole("textbox", { name: "Project name" }),
    " draft",
  );
  await user.click(screen.getByRole("button", { name: "← All projects" }));
  expect(await screen.findByText("Unsaved changes")).toBeTruthy();
});
