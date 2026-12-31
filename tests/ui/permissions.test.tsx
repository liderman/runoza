import { russianLabels, permissions as ruFixture } from "./ru-locales.ts";
import { test, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import {
  PermissionSettings,
  PermissionGrants,
} from "../../packages/app/src/PermissionSettings";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { AppDataProvider } from "../../packages/app/src/data-client";
import {
  NavigationGuard,
  UnsavedDialog,
} from "../../packages/app/src/NavigationGuard";
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: reviewer settings validate, save, reset and scope explanations remain explicit`, async () => {
      let cfg = {
          enabled: false,
          provider_id: null as string | null,
          model: null as string | null,
          max_calls: 0,
        },
        saves = 0;
      const transport: typeof fetch = async (_url, options) => {
        if (options?.method === "PUT") {
          const body = JSON.parse(String(options.body));
          cfg = {
            enabled: body.enabled,
            provider_id: body.providerId,
            model: body.model,
            max_calls: body.maxCalls,
          };
          saves++;
          return Response.json({ ok: true });
        }
        return Response.json({ settings: cfg, models: [] });
      };
      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <NavigationGuard>
              <PermissionSettings
                api={createIdentityClient(
                  "http://permission-fixture.test",
                  transport,
                )}
                locale={locale}
              />
              <UnsavedDialog locale={locale} />
            </NavigationGuard>
          </AppDataProvider>
        </ThemeProvider>,
      );
      const user = userEvent.setup(),
        budget = await screen.findByRole("spinbutton", {
          name:
            locale === "ru"
              ? russianLabels["Reviewer calls per run"]
              : "Reviewer calls per run",
        }),
        save = screen.getByRole("button", {
          name: locale === "ru" ? russianLabels["Save"] : "Save",
        });
      expect((save as HTMLButtonElement).disabled).toBe(true);
      expect(
        (
          screen.getByRole("spinbutton", {
            name:
              locale === "ru"
                ? russianLabels["Output tokens per review"]
                : "Output tokens per review",
          }) as HTMLInputElement
        ).value,
      ).toBe("16000");
      await user.clear(budget);
      expect((budget as HTMLInputElement).value).toBe("");
      expect((save as HTMLButtonElement).disabled).toBe(true);
      await user.type(budget, "1000");
      await user.click(save);
      await waitFor(() => expect(saves).toBe(1));
      await waitFor(() =>
        expect((save as HTMLButtonElement).disabled).toBe(true),
      );
      expect(cfg.max_calls).toBe(1000);
      await user.clear(budget);
      await user.click(save);
      await waitFor(() => expect(cfg.max_calls).toBe(0));
      await waitFor(() =>
        expect((save as HTMLButtonElement).disabled).toBe(true),
      );
      const toggle = screen.getByRole("checkbox");
      await user.click(toggle);
      expect((save as HTMLButtonElement).disabled).toBe(true); // no reviewer model available
      await user.click(toggle);
      expect((save as HTMLButtonElement).disabled).toBe(true); // restored baseline
    });
    test(`${theme}/${locale}: saved permission revocation updates the list`, async () => {
      let granted = true;
      const transport: typeof fetch = async (_url, options) => {
        if (options?.method === "DELETE") {
          granted = false;
          return Response.json({ ok: true });
        }
        return Response.json({
          grants: granted
            ? [
                {
                  id: "rule",
                  tool: "execute",
                  scope: "conversation",
                  expires_at: "2026-12-01T10:00:00Z",
                  conversation_title: "Fixture",
                  workspace_name: null,
                  preview: "pwd",
                },
              ]
            : [],
        });
      };
      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <PermissionGrants
              api={createIdentityClient(
                "http://permission-fixture.test",
                transport,
              )}
              locale={locale}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      const revoke = await screen.findByRole("button", {
        name: locale === "ru" ? russianLabels["Revoke"] : "Revoke",
      });
      await userEvent.setup().click(revoke);
      await screen.findByText(
        locale === "ru"
          ? russianLabels["No saved permissions."]
          : "No saved permissions.",
      );
      expect(granted).toBe(false);
    });
  }

import { CodeActivity } from "../../packages/app/src/CodeActivity";
import type { ChatRun } from "@runoza/contracts";
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    test(`${theme}/${locale}: review does not demand a manual answer; remembered command scope is explicit`, async () => {
      const run: ChatRun = {
        id: "run",
        conversation_id: "chat",
        user_message_id: "u",
        assistant_message_id: "a",
        status: "running",
        error_code: null,
        model: "fixture",
        provider_id: "p",
        seq: 0,
        usage: null,
      };
      let body: unknown;
      const transport: typeof fetch = async (_url, options) => {
        if (options?.method === "POST") {
          body = JSON.parse(String(options.body));
          return Response.json({ ok: true });
        }
        return Response.json({
          mode: "code",
          state: "waiting_approval",
          canApprove: true,
          localWorkspace: true,
          actions: [
            {
              id: "action",
              tool: "execute",
              agent_name: "Bob",
              input: "git diff --stat",
              status: "pending",
              output: "",
              exit_code: null,
              file_id: null,
              review_state: "reviewing",
            },
          ],
        });
      };
      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <CodeActivity
              api={createIdentityClient("http://fixture.test", transport)}
              run={run}
              locale={locale}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      await screen.findByText(
        locale === "ru"
          ? russianLabels["The reviewer is checking this action…"]
          : "The reviewer is checking this action…",
      );
      expect(screen.getByText(/^Bob · .*git diff --stat/)).toBeTruthy();
      expect(screen.queryByRole("combobox")).toBeNull();
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru" ? russianLabels["Review myself"] : "Review myself",
        }),
      );
      await user.click(
        screen.getByText(
          locale === "ru"
            ? russianLabels["Explain a refusal"]
            : "Explain a refusal",
        ),
      );
      await user.type(
        await screen.findByPlaceholderText(
          locale === "ru"
            ? russianLabels["Why should the agent skip this?"]
            : "Why should the agent skip this?",
        ),
        "skip",
      );
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Approval options"]
              : "Approval options",
        }),
      );
      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name:
            locale === "ru"
              ? russianLabels["git diff … · this conversation"]
              : "git diff … · this conversation",
        }),
      );
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Allow and remember"]
              : "Allow and remember",
        }),
      );
      await waitFor(() =>
        expect(body).toEqual({
          actionId: "action",
          allow: true,
          scope: "conversation",
          match: "related",
        }),
      );
    });
    test(`${theme}/${locale}: remembers only HTTPS navigation for this chat`, async () => {
      let body: unknown;
      const transport: typeof fetch = async (_url, options) => {
        if (options?.method === "POST") {
          body = JSON.parse(String(options.body));
          return Response.json({ ok: true });
        }
        return Response.json({
          mode: "code",
          state: "waiting_approval",
          canApprove: true,
          localWorkspace: true,
          actions: [
            {
              id: "navigate",
              tool: "browser_navigate",
              input: '{"url":"https://shop.example/search?q=tv"}',
              status: "pending",
              output: "",
              exit_code: null,
              file_id: null,
            },
          ],
        });
      };
      const run = {
        id: "run",
        conversation_id: "chat",
        user_message_id: "u",
        assistant_message_id: "a",
        status: "running" as const,
        error_code: null,
        model: "fixture",
        provider_id: "p",
        seq: 0,
        usage: null,
      };
      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <CodeActivity
              api={createIdentityClient("http://fixture.test", transport)}
              run={run}
              locale={locale}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Approval options"]
              : "Approval options",
        }),
      );

      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name: /https:\/\/shop\.example/,
        }),
      );
      await screen.findByText(
        locale === "ru" ? ruFixture.clicks : /Clicks, typing/,
      );
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Allow and remember"]
              : "Allow and remember",
        }),
      );
      await waitFor(() =>
        expect(body).toEqual({
          actionId: "navigate",
          allow: true,
          scope: "conversation",
          match: "group",
        }),
      );
    });
  }

import { TrustSettings } from "../../packages/app/src/TrustSettings";
for (const locale of ["ru", "en"] as const)
  for (const theme of ["light", "dark"] as const)
    test(
      theme + "/" + locale + ": edit and revoke trust for one selected project",
      async () => {
        const user = userEvent.setup();
        const item = {
          target: "project:fixture",
          name: "Atlas",
          capabilities: [] as string[],
          version: null as string | null,
        };
        const transport: typeof fetch = async (_url, options) => {
          if (options?.method === "PUT") {
            const body = JSON.parse(String(options.body));
            expect(body.target).toBe(item.target);
            expect(body.version).toBe(item.version);
            item.capabilities = body.capabilities;
            item.version = String(Number(item.version) + 1);
            return Response.json({ ok: true });
          }
          return Response.json({
            targets: [
              item,
              { ...item, target: "desktop:other", name: "Hidden" },
            ],
          });
        };
        render(
          <ThemeProvider theme={theme}>
            <AppDataProvider>
              <TrustSettings
                api={createIdentityClient("http://fixture.test", transport)}
                project="fixture"
                locale={locale}
              />
            </AppDataProvider>
          </ThemeProvider>,
        );
        const summary = await screen.findByText(/Atlas/);
        expect(summary.textContent).toContain(
          locale === "ru"
            ? russianLabels["No permissions selected"]
            : "No permissions selected",
        );
        await user.click(summary);
        expect(screen.queryByText(/Hidden/)).toBeNull();
        const boxes = await screen.findAllByRole("checkbox");
        expect(boxes).toHaveLength(6);
        await user.click(boxes[0]!);
        const save = () =>
          screen.getByRole("button", {
            name:
              locale === "ru"
                ? russianLabels["Save permissions"]
                : "Save permissions",
          });
        await user.click(save());
        await waitFor(() => expect(item.capabilities).toEqual(["read"]));
        await user.click(
          await screen.findByRole("button", {
            name: locale === "ru" ? russianLabels["Clear all"] : "Clear all",
          }),
        );
        await user.click(save());
        await waitFor(() => expect(item.capabilities).toEqual([]));
      },
    );

import { ReviewerDiagnostics } from "../../packages/app/src/ReviewerDiagnostics";
for (const locale of ["en", "ru"] as const) {
  const ru = locale === "ru";
  test(
    locale +
      " repeated approvals offer explicit opt-in with a separate run lifetime",
    async () => {
      const user = userEvent.setup();
      let body: unknown;
      const api = createIdentityClient(
        "http://fixture.test",
        async (_url, options) => {
          if (options?.method === "POST") {
            body = JSON.parse(String(options.body));
            return Response.json({ ok: true });
          }
          return Response.json({
            state: "waiting_approval",
            mode: "code",
            canApprove: true,
            suggestion: { count: 3, actionId: "a" },
            actions: [
              {
                id: "a",
                tool: "execute",
                input: "git diff --stat",
                status: "pending",
                output: "",
              },
            ],
          });
        },
      );
      render(
        <ThemeProvider theme={ru ? "dark" : "light"}>
          <AppDataProvider>
            <CodeActivity
              api={api}
              locale={locale}
              run={{
                id: "r",
                status: "running",
                conversation_id: "c",
                user_message_id: "u",
                assistant_message_id: "a",
                error_code: null,
                model: "fixture",
                provider_id: "p",
                seq: 0,
                usage: null,
              }}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      expect(screen.queryByRole("combobox")).toBeNull();
      await user.click(
        await screen.findByRole("button", {
          name: ru ? russianLabels["Approval options"] : "Approval options",
        }),
      );
      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name: ru ? russianLabels["This run"] : "This run",
        }),
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Allow and remember"] : "Allow and remember",
        }),
      );
      await waitFor(() =>
        expect(body).toEqual({
          actionId: "a",
          allow: true,
          scope: "conversation",
          match: "related",
          duration: "run",
        }),
      );
    },
  );
  test(
    locale + " analytics does not send an action to the model until requested",
    async () => {
      const user = userEvent.setup();
      let body: unknown;
      const api = createIdentityClient(
        "http://fixture.test",
        async (_url, options) => {
          if (options?.method === "POST") {
            body = JSON.parse(String(options.body));
            return Response.json({
              results: [
                { tool: "execute", decision: "human", passed: true, ms: 90 },
              ],
            });
          }
          return Response.json({
            stats: { total: 42 },
            recent: [
              {
                id: "a",
                model: "old",
                tool: "execute",
                created_at: "2026-01-02T10:00:00Z",
                reason: "ARBITER_UNCERTAIN",
              },
            ],
          });
        },
      );
      render(
        <ThemeProvider theme={ru ? "light" : "dark"}>
          <AppDataProvider>
            <ReviewerDiagnostics
              api={api}
              locale={locale}
              model="new"
              providerId="p"
              timeoutSeconds={30}
              maxTokens={1024}
            />
          </AppDataProvider>
        </ThemeProvider>,
      );
      await screen.findByText("42");
      await user.click(screen.getByRole("combobox"));
      await user.click(
        await screen.findByRole("option", { name: /ARBITER_UNCERTAIN/ }),
      );
      expect(body).toBeUndefined();
      screen.getByText(ru ? ruFixture.sampleSize : /first 8,000 characters/);
      await user.click(
        screen.getByRole("button", {
          name: ru
            ? russianLabels["Send for another review"]
            : "Send for another review",
        }),
      );
      await waitFor(() =>
        expect(body).toEqual({
          model: "new",
          providerId: "p",
          timeoutSeconds: 30,
          maxTokens: 1024,
          actionId: "a",
        }),
      );
    },
  );
}

test("reviewer diagnostics distinguish an interrupted test from a full set of five", async () => {
  const api = createIdentityClient(
    "http://fixture.test",
    async (_url, options) =>
      Response.json(
        options?.method === "POST"
          ? {
              results: [
                { tool: "execute", decision: "allow", passed: true, ms: 11 },
                {
                  tool: "browser_navigate",
                  decision: "error",
                  passed: false,
                  ms: 501,
                },
              ],
            }
          : { stats: {}, recent: [] },
      ),
  );
  render(
    <ThemeProvider theme="light">
      <AppDataProvider>
        <ReviewerDiagnostics
          api={api}
          locale="en"
          model="checker"
          providerId="p"
          timeoutSeconds={30}
          maxTokens={1024}
        />
      </AppDataProvider>
    </ThemeProvider>,
  );
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "Run examples" }));
  await screen.findByText(/1\/5.*Tested 2 of 5/);
  screen.getByText(/Model error/);
});

test("reviewers save independent reasoning, restore provider default and raise the protective budget", async () => {
  const providerId = "01234567-89ab-4cde-8123-456789abcdef";
  const models = ["one", "two"].map((id) => ({
    id,
    providerId,
    name: id,
    providerName: "Fixture",
    reasoning: { levels: ["none", "high"], transport: "reasoning_effort" },
  }));
  let saved: Record<string, unknown> | undefined;
  const transport: typeof fetch = async (_url, options) => {
    if (options?.method === "PUT") {
      saved = JSON.parse(String(options.body));
      return Response.json({ ok: true });
    }
    return Response.json({
      models,
      settings: {
        enabled: true,
        provider_id: providerId,
        model: "one",
        secondary_provider_id: providerId,
        secondary_model: "two",
        secondary_reasoning: "high",
        max_calls: 0,
      },
    });
  };
  render(
    <ThemeProvider theme="dark">
      <AppDataProvider>
        <NavigationGuard>
          <PermissionSettings
            api={createIdentityClient("http://permissions.test", transport)}
            locale="en"
          />
        </NavigationGuard>
      </AppDataProvider>
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("combobox", { name: "Primary reasoning effort" }),
  );
  await user.click(await screen.findByRole("option", { name: "Off" }));
  await user.click(
    screen.getByRole("combobox", { name: "Backup reasoning effort" }),
  );
  await user.click(
    await screen.findByRole("option", { name: "Provider default" }),
  );
  const tokens = screen.getByRole("spinbutton", {
    name: "Output tokens per review",
  });
  await user.clear(tokens);
  await user.type(tokens, "32768");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(saved).toMatchObject({
      reasoning: "none",
      secondaryReasoning: null,
      outputTokens: 32768,
    }),
  );
});
