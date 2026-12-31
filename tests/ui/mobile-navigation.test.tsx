import { russianLabels, mobileNavigation as ruFixture } from "./ru-locales.ts";
import { test, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@gravity-ui/uikit";
import { AppShell } from "../../packages/app/src/AppShell";
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: mobile sections navigate to pages rather than conversation IDs`, async () => {
      const onNavigate = vi.fn(),
        onOpenChat = vi.fn();
      render(
        <Provider theme={theme} lang={locale}>
          <AppShell
            page="chat"
            chats={[]}
            projects={[]}
            activeChat={null}
            onNavigate={onNavigate}
            onOpenChat={onOpenChat}
            onOpenProject={() => {}}
            locale={locale}
            email="fixture@example.test"
            admin={true}
            systemAdmin={true}
            onLanguage={() => {}}
            onTheme={() => {}}
            onLogout={() => {}}
            theme={theme}
            busy={false}
          >
            Fixture content
          </AppShell>
        </Provider>,
      );
      const user = userEvent.setup();
      const menu =
        locale === "ru" ? russianLabels["Open navigation"] : "Open navigation";
      await user.click(await screen.findByRole("button", { name: menu }));
      await user.click(
        await screen.findByText(
          locale === "ru" ? russianLabels["Tasks"] : "Tasks",
          {
            exact: true,
          },
        ),
      );
      expect(onNavigate).toHaveBeenCalledWith("schedules");
      expect(onOpenChat).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(
          screen.queryByText(
            locale === "ru" ? russianLabels["Tasks"] : "Tasks",
            {
              exact: true,
            },
          ),
        ).toBeNull(),
      );
      await user.click(await screen.findByRole("button", { name: menu }));
      await user.click(
        await screen.findByText(
          locale === "ru" ? russianLabels["Extensions"] : "Extensions",
          {
            exact: true,
          },
        ),
      );
      expect(onNavigate).toHaveBeenCalledWith("extensions");
      await user.click(await screen.findByRole("button", { name: menu }));
      await user.click(
        screen.getByRole("menuitem", {
          name: locale === "ru" ? russianLabels["Settings"] : "Settings",
        }),
      );
      await user.click(
        await screen.findByRole("menuitem", {
          name:
            locale === "ru"
              ? russianLabels["Administration"]
              : "Administration",
        }),
      );
      expect(onNavigate).toHaveBeenCalledWith("admin");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(onOpenChat).not.toHaveBeenCalled();
    });
  }
test("projects show five rows, expand separately and keep the full recent list", async () => {
  localStorage.removeItem("runoza:sidebar-groups");
  const user = userEvent.setup(),
    onOpenChat = vi.fn();
  const chats = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    title: "Dialog " + i,
    project_id: i ? "p" : null,
    head_id: null,
    created_at: "",
    updated_at: new Date(1000 * i).toISOString(),
  }));
  render(
    <Provider theme="dark" lang="ru">
      <AppShell
        page="chat"
        chats={chats}
        projects={[
          {
            id: "p",
            name: "Design",
            role: "owner",
            owner_id: "me",
            instructions: "",
          },
        ]}
        activeChat={null}
        onOpenChat={onOpenChat}
        onOpenProject={vi.fn()}
        onNavigate={vi.fn()}
        locale="ru"
        email="test@example.test"
        admin={false}
        systemAdmin={false}
        onLanguage={vi.fn()}
        onTheme={vi.fn()}
        onLogout={vi.fn()}
        theme="dark"
        busy={false}
      >
        Content
      </AppShell>
    </Provider>,
  );
  await user.click(
    await screen.findByRole("button", {
      name: russianLabels["Open navigation"],
    }),
  );
  expect(await screen.findByText(ruFixture.recent)).toBeTruthy();
  expect(screen.getAllByText("Dialog 1")).toHaveLength(1);
  expect(screen.getAllByText("Dialog 6")).toHaveLength(2);
  await user.click(screen.getByText(ruFixture.showAll));
  expect(screen.getAllByText("Dialog 1")).toHaveLength(2);
  await user.click(screen.getByText("Design"));
  expect(screen.getAllByText("Dialog 6")).toHaveLength(1);
  expect(screen.getByText("Dialog 0")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: ruFixture.newChat }));
  expect(onOpenChat).toHaveBeenCalledWith(null, "p");
});
