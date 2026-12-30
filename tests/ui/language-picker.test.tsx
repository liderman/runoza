import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "@gravity-ui/uikit";
import { LanguagePicker, languages } from "@runoza/ui";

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
      await user.click(screen.getByText("العربية"));
      expect(onChange).toHaveBeenCalledWith("ar");
      rerender(
        <Provider theme={theme} lang="ar" direction="rtl">
          <LanguagePicker locale="ar" onChange={onChange} />
        </Provider>,
      );
      const button = screen.getByLabelText("اللغة · العربية");
      button.focus();
      await user.keyboard("{Enter}");
      expect(await screen.findByText("简体中文")).toBeTruthy();
      await user.keyboard("{Escape}");
      expect(onChange).toHaveBeenCalledTimes(1);
    },
  );
