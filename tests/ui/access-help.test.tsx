import { accessHelp as ruFixture, russianLabels } from "./ru-locales.ts";
import { afterEach, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { RunozaApp } from "../../packages/app/src/RunozaApp";
import { translator, type Locale } from "../../packages/app/src/locales";
import { featureHelp } from "../../packages/app/src/access-help-locales";
import { authBodies } from "@runoza/contracts";

afterEach(() => window.history.replaceState(null, "", "/"));

function renderAdmin(locale: Locale, section: string) {
  const values: Record<string, unknown> = {
    "/auth/options": { bootstrapRequired: false, ssoEnabled: true },
    "/auth/me": {
      user: {
        id: "admin",
        email: "admin@example.test",
        name: "Admin",
        organizationId: "team",
        role: "org_admin",
        systemAdmin: true,
        locale,
      },
      csrfToken: "test",
    },
    "/auth/sessions": { sessions: [] },
    "/conversations": { conversations: [] },
    "/projects": { projects: [] },
    "/admin/users": { users: [] },
    "/admin/audit": {
      events: [
        { id: "1", event: "user.created", created_at: "2026-01-02T10:00:00Z" },
        {
          id: "3",
          event: "permission.review.ARBITER_BUDGET",
          created_at: "2026-01-02T10:02:00Z",
        },
        {
          id: "4",
          event: "schedule.paused",
          created_at: "2026-01-02T10:03:00Z",
        },
        { id: "2", event: "future.event", created_at: "2026-01-02T10:01:00Z" },
      ],
    },
    "/features": {
      flags: Object.fromEntries(
        Object.keys(authBodies.flags.properties).map((key) => [key, false]),
      ),
    },
    "/admin/oidc": {
      issuer: "https://id.example.test",
      clientId: "atlas",
      enabled: true,
      allowSignup: false,
      hasSecret: true,
    },
  };
  const writes: string[] = [];
  const api = createIdentityClient(
    "https://fixture.test",
    async (url, opts) => {
      const path = new URL(String(url)).pathname.replace("/api/v1", "");
      if (opts?.method && opts.method !== "GET") writes.push(path);
      return Response.json(values[path] ?? {});
    },
  );
  const platform = {
    readPreference: () => null,
    writePreference: () => {},
    navigate: () => {},
    setLanguage: () => {},
    preferredLanguage: locale,
  };
  window.history.replaceState(null, "", "/admin/" + section);
  render(<RunozaApp api={api} platform={platform} />);
  return writes;
}

for (const locale of ["ru", "en"] as const) {
  const t = translator(locale);
  const help = (key: string) =>
    locale === "ru"
      ? ruFixture.helpPrefix + t(key) + "»"
      : "Help for " + t(key);

  test(
    locale +
      " audit shows translated names and keeps unrecognized events legible",
    async () => {
      const writes = renderAdmin(locale, "audit");
      await screen.findByText("future.event");
      screen.getByText(t("user.created"));
      screen.getByText(
        locale === "ru"
          ? russianLabels["Review call limit reached"]
          : "Review call limit reached",
      );
      screen.getByText(
        locale === "ru" ? russianLabels["Schedule paused"] : "Schedule paused",
      );
      expect(screen.queryByText(t("error"))).toBeNull();
      expect(writes).toEqual([]);
    },
  );

  test(
    locale +
      " feature help is specific to every organization flag and leaves switches unchanged",
    async () => {
      const user = userEvent.setup();
      const writes = renderAdmin(locale, "features");
      const keys = Object.keys(authBodies.flags.properties);
      await screen.findByRole("checkbox", { name: t("code") });
      for (const key of keys) {
        expect(featureHelp(key, locale)).toBeTruthy();
        screen.getByRole("button", { name: help(key) });
      }
      await user.click(screen.getByRole("button", { name: help("code") }));
      const helpText = await screen.findByText(featureHelp("code", locale)!);
      expect(helpText.textContent).toMatch(
        locale === "ru"
          ? ruFixture.controlHelp
          : /browser and Mac windows outside Plan mode/,
      );
      expect(
        screen.getByRole<HTMLInputElement>("checkbox", { name: t("code") })
          .checked,
      ).toBe(false);
      expect(writes).toEqual([]);
    },
  );

  test(
    locale +
      " SSO help and required marker reflect when an existing secret can be retained",
    async () => {
      const user = userEvent.setup();
      const writes = renderAdmin(locale, "sso");
      const client = await screen.findByDisplayValue("atlas");
      const secret = screen.getByLabelText<HTMLInputElement>(t("clientSecret"));
      expect(secret.required).toBe(false);
      for (const key of [
        "issuer",
        "clientId",
        "clientSecret",
        "enabled",
        "allowSignup",
      ])
        screen.getByRole("button", { name: help(key) });
      await user.click(
        screen.getByRole("button", { name: help("clientSecret") }),
      );
      await screen.findByText(
        locale === "ru"
          ? ruFixture.secretHelp
          : /Enter the secret for this client/,
      );
      await user.type(client, "2");
      expect(secret.required).toBe(true);
      await user.keyboard("{Backspace}");
      expect(secret.required).toBe(false);
      await user.type(
        screen.getByDisplayValue("https://id.example.test"),
        "/org",
      );
      expect(secret.required).toBe(true);
      expect(writes).toEqual([]);
    },
  );
}
