import { russianLabels, search as ruFixture } from "./ru-locales.ts";
import { test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import { SearchSettingsPanel } from "../../packages/app/src/SearchSettingsPanel.tsx";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard.tsx";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const)
    test(
      "admin web search creation, testing, secret retention and revocation " +
        locale +
        " " +
        theme,
      async () => {
        const user = userEvent.setup(),
          ru = locale === "ru";
        let saved: Record<string, unknown> | null = null;
        const request = vi.fn(
          async (
            path: string,
            method = "GET",
            body?: Record<string, unknown>,
          ) => {
            if (path.endsWith("/test")) return { ok: true };
            if (method === "GET")
              return {
                kinds: [{ id: "exa", name: "Exa" }],
                providers: saved ? [saved] : [],
              };
            if (method === "DELETE") saved = null;
            else {
              saved = { ...body, id: "fixture" };
              delete saved.apiKey;
            }
            return { ok: true };
          },
        );
        render(
          <ThemeProvider theme={theme}>
            <NavigationGuard>
              <SearchSettingsPanel
                api={{ request } as unknown as IdentityClient}
                locale={locale}
              />
            </NavigationGuard>
          </ThemeProvider>,
        );
        const button = (name: string) => screen.findByRole("button", { name });
        const add = await button(
          ru ? russianLabels["Add provider"] : "Add provider",
        );
        await user.hover(add);
        await user.click(add);
        const key = screen.getByLabelText(/API/, { selector: "input" });
        expect(key.getAttribute("type")).toBe("password");
        await user.type(key, "synthetic-key");
        expect(document.activeElement).toBe(key);
        await user.click(
          await button(
            ru ? russianLabels["Test connection"] : "Test connection",
          ),
        );
        await screen.findByText(ruFixture.testResponse);
        await user.click(await button(ru ? russianLabels["Save"] : "Save"));
        const edit = ru ? ruFixture.edit : "Edit";
        await user.click(await button(edit));
        expect(
          (
            screen.getByLabelText(/API/, {
              selector: "input",
            }) as HTMLInputElement
          ).value,
        ).toBe("");
        await user.click(
          screen.getByText(
            ru ? russianLabels["Available to agent"] : "Available to agent",
          ),
        );
        await user.click(await button(ru ? russianLabels["Save"] : "Save"));
        await screen.findByText(ru ? russianLabels["Disabled"] : "Disabled");
        const put = request.mock.calls.find((c) => c[1] === "PUT")!;
        expect(put[2]).not.toHaveProperty("apiKey");
        expect(put[2]?.enabled).toBe(false);
        await user.click(await button(edit));
        for (let step = 0; step < 2; step++)
          await user.click(
            await button(ru ? russianLabels["Delete"] : "Delete"),
          );
        await button(ru ? russianLabels["Add provider"] : "Add provider");
        expect(saved).toBeNull();
      },
      15000,
    );
