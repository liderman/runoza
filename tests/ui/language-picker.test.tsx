import { arabicLanguageTitle } from "../fixtures/locales.ts";
import { languagePicker as ruFixture } from "./ru-locales.ts";
import { test, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@gravity-ui/uikit";
import { LanguagePicker, languages } from "@runoza/ui";

test("compact language menu sizes to its options after switching Arabic to Russian", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const picker = (locale: "ru" | "ar") => (
    <Provider
      theme="dark"
      lang={locale}
      direction={locale === "ar" ? "rtl" : "ltr"}
    >
      <LanguagePicker locale={locale} onChange={onChange} compact />
    </Provider>
  );

  // jsdom has no layout. Give the two-letter trigger its measured width.
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(10, 10, 40, 28));
  try {
    const { rerender } = render(picker("ru"));
    await user.click(screen.getByLabelText(ruFixture.languageTitle));
    await user.click(await screen.findByText(languages.ar));
    expect(onChange).toHaveBeenLastCalledWith("ar");
    rerender(picker("ar"));
    await user.click(screen.getByLabelText(arabicLanguageTitle));
    await user.click(await screen.findByText(ruFixture.languageName));
    expect(onChange).toHaveBeenLastCalledWith("ru");
    rerender(picker("ru"));
    await user.click(screen.getByLabelText(ruFixture.languageTitle));
    const longest = await screen.findByText(languages["pt-br"]);
    await waitFor(() => {
      const popup = longest.closest<HTMLElement>(
        "[data-floating-ui-placement]",
      );
      expect(popup?.style.minWidth).toBeTruthy();
      expect(popup?.style.width).not.toMatch(/^[\d.]+px$/);
    });
  } finally {
    rect.mockRestore();
  }
});

for (const theme of ["light", "dark"] as const)
  test(
    "language menu lists native names and supports keyboard selection in " +
      theme,
    async () => {
      const user = userEvent.setup(),
        onChange = vi.fn();
      const { rerender } = render(
        <Provider theme={theme} lang="en">
          <LanguagePicker locale="en" onChange={onChange} compact />
        </Provider>,
      );
      await user.click(screen.getByLabelText("Language · English"));
      for (const language of Object.values(languages))
        expect(await screen.findByText(language)).toBeTruthy();
      await user.click(screen.getByText(languages.ar));
      expect(onChange).toHaveBeenCalledWith("ar");
      rerender(
        <Provider theme={theme} lang="ar" direction="rtl">
          <LanguagePicker locale="ar" onChange={onChange} />
        </Provider>,
      );
      const button = screen.getByLabelText(arabicLanguageTitle);
      button.focus();
      await user.keyboard("{Enter}");
      expect(await screen.findByText(languages["zh-cn"])).toBeTruthy();
      await user.keyboard("{Escape}");
      expect(onChange).toHaveBeenCalledTimes(1);
    },
  );
