import { expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { ComposerAddMenu } from "../../packages/app/src/ComposerAddMenu";

for (const theme of ["dark", "light"] as const) {
  test(`composer quick menu: opens, selects and returns focus by keyboard (${theme})`, async () => {
    const user = userEvent.setup();
    const choose = vi.fn();
    render(
      <ThemeProvider theme={theme}>
        <ComposerAddMenu
          locale="en"
          disabled={false}
          attachmentCount={2}
          widgetMode="auto"
          onWidgetModeChange={vi.fn()}
          onChoose={choose}
        />
      </ThemeProvider>,
    );
    const trigger = screen.getByRole("button", {
      name: "Add to message · Attachments (2)",
    });
    await user.tab();
    expect(document.activeElement).toBe(trigger);
    await user.keyboard("{Enter}");
    const first = await screen.findByRole("menuitem", {
      name: "Attachments (2)",
    });
    await waitFor(() => expect(document.activeElement).toBe(first));
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(choose).toHaveBeenCalledWith("mcp");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    await user.keyboard("{Space}");
    expect(
      await screen.findByRole("menuitem", { name: "Skills" }),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(choose).toHaveBeenCalledTimes(1);
  });
}

test("widget preferences open from Add and return focus after a keyboard selection", async () => {
  const user = userEvent.setup();
  const onWidgetModeChange = vi.fn();
  const onChoose = vi.fn();
  render(
    <ThemeProvider theme="light">
      <ComposerAddMenu
        locale="en"
        disabled={false}
        attachmentCount={0}
        widgetMode="auto"
        onWidgetModeChange={onWidgetModeChange}
        onChoose={onChoose}
      />
    </ThemeProvider>,
  );
  expect(screen.queryByText("Interactive answers")).toBeNull();
  const trigger = screen.getByRole("button", { name: "Add to message" });
  await user.tab();
  await user.keyboard("{Enter}");
  const first = await screen.findByRole("menuitem", { name: "Attachments" });
  await waitFor(() => expect(document.activeElement).toBe(first));
  await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
  const settings = screen.getByRole("menuitem", {
    name: /Interactive answers/,
  });
  await waitFor(() => expect(document.activeElement).toBe(settings));
  await user.keyboard("{ArrowRight}");
  const selected = await screen.findByRole("menuitemcheckbox", {
    name: "Automatic widgets",
    checked: true,
  });
  await waitFor(() => expect(document.activeElement).toBe(selected));
  await user.keyboard("{ArrowDown}{Enter}");
  expect(onWidgetModeChange).toHaveBeenCalledWith("requested");
  expect(onChoose).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

test("narrow screens show widget modes directly inside Add", async () => {
  const user = userEvent.setup();
  const onWidgetModeChange = vi.fn();
  const mock = vi.spyOn(window, "matchMedia");
  const media = window.matchMedia("(max-width: 560px)");
  mock.mockImplementation((q) => ({
    ...media,
    matches: q === "(max-width: 560px)",
  }));
  try {
    render(
      <ThemeProvider theme="dark">
        <ComposerAddMenu
          locale="en"
          disabled={false}
          attachmentCount={0}
          widgetMode="text"
          onWidgetModeChange={onWidgetModeChange}
          onChoose={vi.fn()}
        />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Add to message" }));
    expect(
      await screen.findByRole("menuitemcheckbox", {
        name: "Text only",
        checked: true,
      }),
    ).toBeTruthy();
    await user.click(
      screen.getByRole("menuitemcheckbox", { name: "Automatic widgets" }),
    );
    expect(onWidgetModeChange).toHaveBeenCalledWith("auto");
  } finally {
    mock.mockRestore();
  }
});
