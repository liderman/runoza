import { russianLabels, schedules as ruFixture } from "./ru-locales.ts";
import userEvent from "@testing-library/user-event";
import { test, expect } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { Schedules } from "../../packages/app/src/Schedules";
import { createDataClient } from "../../packages/app/src/data-client";
import {
  NavigationGuard,
  UnsavedDialog,
} from "../../packages/app/src/NavigationGuard";
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: schedules clear connection warning after a successful reload`, async () => {
      let online = false;
      const writes: string[] = [];
      const transport: typeof fetch = async (url, options) => {
        const path = new URL(String(url)).pathname;
        if (options?.method === "POST") writes.push(path);
        if (path.endsWith("/models")) return Response.json({ models: [] });
        if (!online)
          return Response.json({ code: "UNAVAILABLE" }, { status: 503 });
        return Response.json({ schedules: [] });
      };
      const client = createDataClient();
      const view = render(
        <ThemeProvider theme={theme}>
          <QueryClientProvider client={client}>
            <NavigationGuard>
              <Schedules
                api={createIdentityClient(
                  "http://schedules-fixture.test",
                  transport,
                )}
                locale={locale}
                chats={[]}
                onOpenChat={() => {}}
              />
              <UnsavedDialog locale={locale} />
            </NavigationGuard>
          </QueryClientProvider>
        </ThemeProvider>,
      );
      const warning =
        locale === "ru"
          ? russianLabels["Connection interrupted. Retrying…"]
          : "Connection interrupted. Retrying…";
      expect(await screen.findByText(warning)).toBeTruthy();
      online = true;
      await act(async () => {
        await client.refetchQueries({ queryKey: ["schedules"] });
      });
      await waitFor(() => expect(screen.queryByText(warning)).toBeNull());
      expect(
        await screen.findByText(
          locale === "ru" ? ruFixture.required : /you need an available model/,
        ),
      ).toBeTruthy();
      expect(
        (
          screen.getByRole("button", {
            name:
              locale === "ru" ? russianLabels["Create task"] : "Create task",
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
      expect(writes.filter((p) => p.endsWith("/schedules"))).toHaveLength(0);
      view.unmount();
      client.clear();
    });
  }

for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: task form keeps edits, discards them, and reopens cleanly`, async () => {
      const writes: string[] = [];
      const transport: typeof fetch = async (url, options) => {
        const path = new URL(String(url)).pathname;
        if (options?.method === "POST") {
          writes.push(path);
          if (path.endsWith("/preview")) return Response.json({ next: null });
          throw Error("No task save expected");
        }
        return Response.json(
          path.endsWith("/models")
            ? {
                models: [
                  {
                    id: "fixture",
                    providerId: "provider-test",
                    providerName: "Fixture",
                  },
                ],
              }
            : { schedules: [] },
        );
      };
      const client = createDataClient();
      const view = render(
        <ThemeProvider theme={theme}>
          <QueryClientProvider client={client}>
            <NavigationGuard>
              <Schedules
                api={createIdentityClient(
                  "http://schedules-fixture.test",
                  transport,
                )}
                locale={locale}
                chats={[
                  {
                    id: "chat-test",
                    title: "Fixture chat",
                    head_id: null,
                    created_at: "2026-11-12T00:00:00Z",
                    updated_at: "2026-11-12T00:00:00Z",
                  },
                ]}
                onOpenChat={() => {}}
              />
              <UnsavedDialog locale={locale} />
            </NavigationGuard>
          </QueryClientProvider>
        </ThemeProvider>,
      );
      const user = userEvent.setup();
      const createName =
        locale === "ru" ? russianLabels["Create task"] : "Create task";
      const cancelName = locale === "ru" ? russianLabels["Cancel"] : "Cancel";
      const fieldName = locale === "ru" ? russianLabels["Name"] : "Name";
      const create = await screen.findByRole("button", { name: createName });
      await waitFor(() =>
        expect((create as HTMLButtonElement).disabled).toBe(false),
      );
      await user.click(create);
      const nameField = await screen.findByRole("textbox", { name: fieldName });
      await waitFor(() => expect(document.activeElement).toBe(nameField));
      await user.type(nameField, "Keep this draft");
      expect(
        (
          (await screen.findByRole("textbox", {
            name: fieldName,
          })) as HTMLInputElement
        ).value,
      ).toBe("Keep this draft");
      await user.click(screen.getByRole("button", { name: cancelName }));
      await user.click(
        await screen.findByRole("button", {
          name:
            locale === "ru" ? russianLabels["Keep editing"] : "Keep editing",
        }),
      );
      expect(
        (
          (await screen.findByRole("textbox", {
            name: fieldName,
          })) as HTMLInputElement
        ).value,
      ).toBe("Keep this draft");
      await user.click(screen.getByRole("button", { name: cancelName }));
      await user.click(
        await screen.findByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Discard changes"]
              : "Discard changes",
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await user.click(create);
      expect(
        (
          (await screen.findByRole("textbox", {
            name: fieldName,
          })) as HTMLInputElement
        ).value,
      ).toBe("");
      await user.click(screen.getByRole("button", { name: cancelName }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(writes.filter((path) => !path.endsWith("/preview"))).toEqual([]);
      view.unmount();
      client.clear();
    });
  }

test("a task can create a project chat with full access without an existing chat", async () => {
  const user = userEvent.setup();
  const projectId = "59a4993d-ae3c-4c55-9066-e91889fd6d83";
  const configWrites: unknown[] = [];
  const api = createIdentityClient(
    "http://task-fixture.test",
    async (url, options) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/permissions/options"))
        return Response.json({ arbiterEnabled: true });
      if (path.endsWith("/models"))
        return Response.json({
          models: [
            {
              id: "fixture",
              providerId: "71844246-9e90-42de-9a9d-b34405016eec",
              providerName: "Local",
            },
          ],
        });
      if (path.endsWith("/preview")) return Response.json({ next: null });
      if (path.endsWith("/schedules") && options?.method === "POST") {
        configWrites.push(JSON.parse(String(options.body)).config);
        return Response.json({ id: "task" });
      }
      return Response.json({ schedules: [] });
    },
  );
  const client = createDataClient();
  render(
    <ThemeProvider theme="dark">
      <QueryClientProvider client={client}>
        <NavigationGuard>
          <Schedules
            api={api}
            locale="en"
            chats={[]}
            projects={[
              {
                id: projectId,
                name: "Fixture project",
                instructions: "",
                role: "owner",
                owner_id: "user",
              },
            ]}
            onOpenChat={() => {}}
          />
        </NavigationGuard>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  const create = screen.getByRole("button", { name: "Create task" });
  await waitFor(() =>
    expect((create as HTMLButtonElement).disabled).toBe(false),
  );
  await user.click(create);
  const name = await screen.findByRole("textbox", { name: "Name" });
  expect(name.getAttribute("maxlength")).toBe("100");
  expect(
    screen
      .getByRole("textbox", { name: "Task instructions" })
      .getAttribute("maxlength"),
  ).toBe("32000");
  expect(screen.getByLabelText("Help for Model")).toBeTruthy();
  // Let the modal take initial focus before interacting with its popups.
  await waitFor(() => expect(document.activeElement).toBe(name));
  await user.type(name, "Fresh chat");
  await user.type(
    screen.getByRole("textbox", { name: "Task instructions" }),
    "Read a fixture",
  );
  await user.click(screen.getByRole("combobox", { name: "Task tools" }));
  await user.click(
    await screen.findByRole("option", {
      name: "Commands on the Runóza server",
    }),
  );
  const next = () => user.click(screen.getByRole("button", { name: "Next" }));
  await next();
  await user.click(
    screen.getByRole("combobox", { name: "Result conversation" }),
  );
  await user.click(
    await screen.findByRole("option", { name: "New chat · Fixture project" }),
  );
  await user.click(
    screen.getByRole("menuitem", { name: "Task action approval: Ask me" }),
  );
  expect(screen.queryByText("Plan mode")).toBeNull();
  expect(screen.getByText("Approve for me")).toBeTruthy();
  await user.click(screen.getByText("Full access", { exact: true }));
  await user.click(
    await screen.findByRole("button", { name: "Choose full access" }),
  );
  expect(
    screen.getByRole("menuitem", { name: "Task action approval: Full access" }),
  ).toBeTruthy();
  await next();
  await next();
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(configWrites).toHaveLength(1));
  expect(configWrites[0]).toMatchObject({
    conversationId: null,
    projectId,
    mode: "code",
    approvalMode: "full",
    desktopWorkspaceId: null,
  });
});
