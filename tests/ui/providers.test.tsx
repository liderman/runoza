import { russianLabels, providers as ruFixture } from "./ru-locales.ts";
import { AppDataProvider } from "../../packages/app/src/data-client";
import { test, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { ProviderSettings } from "../../packages/app/src/ProviderSettings";
import { NavigationGuard } from "../../packages/app/src/NavigationGuard";
import type { ProviderView } from "../../packages/contracts/src/chat";
for (const theme of ["light", "dark"] as const)
  for (const locale of ["en", "ru"] as const) {
    function fixture(existing: boolean, catalogError?: string) {
      let providers: ProviderView[] = existing
        ? [
            {
              id: "provider-test",
              name: "Test gateway",
              kind: "openrouter",
              base_url: "https://openrouter.ai/api/v1",
              enabled: true,
              models: [],
              hasSecret: true,
            },
          ]
        : [];
      const writes: { method: string; body: Record<string, unknown> }[] = [];
      const transport: typeof fetch = async (url, options) => {
        const path = new URL(String(url)).pathname;
        if (path === "/api/v1/admin/provider-presets")
          return Response.json({
            presets: [
              {
                id: "openrouter",
                name: "OpenRouter",
                kind: "openrouter",
                baseUrl: "https://openrouter.ai/api/v1",
                docs: "https://openrouter.ai/docs/quickstart",
              },
              {
                id: "google-vertex",
                name: "Google Vertex AI",
                kind: "compatible",
                parameter: "project",
                manual: true,
                docs: "https://docs.cloud.google.com/",
                baseUrl:
                  "https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/endpoints/openapi",
              },
            ],
          });
        if (path === "/api/v1/admin/models")
          return Response.json({ providers: [], models: [] });
        if (path.endsWith("/test-chat")) {
          writes.push({
            method: "test-chat",
            body: JSON.parse(String(options?.body)),
          });
          return Response.json({ ok: true });
        }
        if (!path.startsWith("/api/v1/admin/providers"))
          throw Error("Unexpected request");
        if (options?.method && options.method !== "GET") {
          const body = JSON.parse(String(options.body));
          writes.push({ method: options.method, body });
          providers = [
            {
              id: "provider-test",
              name: body.name,
              kind: body.kind,
              base_url: body.baseUrl,
              enabled: body.enabled,
              models: [],
              hasSecret: true,
              providerBrand: body.baseUrl.includes("googleapis.com")
                ? "google-vertex"
                : "openrouter",
            },
          ];
          return Response.json({
            id: "provider-test",
            catalog: { error: catalogError },
          });
        }
        return Response.json({ providers });
      };
      render(
        <ThemeProvider theme={theme}>
          <AppDataProvider>
            <NavigationGuard>
              <ProviderSettings
                api={createIdentityClient("http://ui-fixture.test", transport)}
                locale={locale}
                onModels={() => {}}
              />
            </NavigationGuard>
          </AppDataProvider>
        </ThemeProvider>,
      );
      return { writes };
    }
    test(`${theme}/${locale}: switching to Vertex clears secrets, builds the URL and tests the saved model only on request`, async () => {
      const ru = locale === "ru";
      const { writes } = fixture(false);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name: ru ? russianLabels["Add provider"] : "Add provider",
        }),
      );
      const key = () =>
        screen.getByLabelText(
          ru ? ruFixture.credentialLabel : /^(API key|OAuth access token)/,
          {
            selector: "input",
          },
        ) as HTMLInputElement;
      await user.type(key(), "previous-key");
      await user.click(
        await screen.findByLabelText(
          ru ? russianLabels["Provider preset"] : "Provider preset",
        ),
      );
      await user.click(await screen.findByText("Google Vertex AI"));
      expect(key().value).toBe("");
      expect(key().disabled).toBe(true);
      const field = screen.getByRole("textbox", {
        name: ru
          ? russianLabels["Google Cloud project ID"]
          : "Google Cloud project ID",
      });
      await user.type(field, "my-project-123");
      await user.type(key(), "new-key");
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Save provider"] : "Save provider",
        }),
      );
      const model = await screen.findByRole("textbox", {
        name: ru ? russianLabels["Model ID"] : "Model ID",
      });
      expect(writes).toHaveLength(1);
      expect(writes[0]!.body).toMatchObject({
        baseUrl:
          "https://aiplatform.googleapis.com/v1/projects/my-project-123/locations/global/endpoints/openapi",
        apiKey: "new-key",
        kind: "compatible",
      });
      expect(
        screen.queryByRole("button", {
          name: ru ? russianLabels["Test catalog"] : "Test catalog",
        }),
      ).toBeNull();
      await user.type(model, "google/example");
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Test reply"] : "Test reply",
        }),
      );
      await screen.findByText(ru ? ruFixture.response : /Text reply received/);
      expect(writes[1]).toEqual({
        method: "test-chat",
        body: { model: "google/example" },
      });
    }, 15000);
    test(`${theme}/${locale}: a saved provider can still fail discovery`, async () => {
      const ru = locale === "ru";
      fixture(true, "PROVIDER_UNAVAILABLE");
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name: ru ? russianLabels["Edit"] : "Edit",
        }),
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? russianLabels["Save provider"] : "Save provider",
        }),
      );
      await screen.findByText(
        ru ? ruFixture.saved : /Provider saved, but the catalog/,
      );
    });
    test(`${theme}/${locale}: new OpenRouter connection rejects an empty key before sending`, async () => {
      const { writes } = fixture(false);
      const user = userEvent.setup();
      const add = await screen.findByRole("button", {
        name: locale === "ru" ? russianLabels["Add provider"] : "Add provider",
      });
      await waitFor(() =>
        expect((add as HTMLButtonElement).disabled).toBe(false),
      );
      await user.click(add);
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru" ? russianLabels["Save provider"] : "Save provider",
        }),
      );
      expect(
        await screen.findByText(
          locale === "ru"
            ? russianLabels["Enter an API key."]
            : "Enter an API key.",
        ),
      ).toBeTruthy();
      expect(writes).toHaveLength(0);
      await user.click(
        screen.getByRole("button", {
          name: locale === "ru" ? russianLabels["Cancel"] : "Cancel",
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
    test(`${theme}/${locale}: form reset and restored values do not retain a dirty warning`, async () => {
      const { writes } = fixture(true);
      const user = userEvent.setup();
      const editName = locale === "ru" ? russianLabels["Edit"] : "Edit";
      await user.click(await screen.findByRole("button", { name: editName }));
      const fieldName =
        locale === "ru" ? russianLabels["Connection name"] : "Connection name";
      await user.type(
        screen.getByRole("textbox", { name: fieldName }),
        " changed",
      );
      await user.click(
        screen.getByRole("button", {
          name: locale === "ru" ? russianLabels["Cancel"] : "Cancel",
        }),
      );
      await user.click(
        await screen.findByRole("button", {
          name:
            locale === "ru"
              ? russianLabels["Discard changes"]
              : "Discard changes",
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await user.click(screen.getByRole("button", { name: editName }));
      const field = screen.getByRole("textbox", { name: fieldName });
      expect((field as HTMLInputElement).value).toBe("Test gateway");
      await user.type(field, " changed");
      await user.clear(field);
      await user.type(field, "Test gateway");
      await user.click(
        screen.getByRole("button", {
          name: locale === "ru" ? russianLabels["Cancel"] : "Cancel",
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(writes).toHaveLength(0);
    });
    test(`${theme}/${locale}: editing preserves an existing key when the field stays empty`, async () => {
      const { writes } = fixture(true);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name: locale === "ru" ? russianLabels["Edit"] : "Edit",
        }),
      );
      expect(
        (
          screen.getByLabelText(
            locale === "ru" ? russianLabels["API key"] : "API key",
            {
              selector: "input",
            },
          ) as HTMLInputElement
        ).value,
      ).toBe("");
      await user.click(
        screen.getByRole("button", {
          name:
            locale === "ru" ? russianLabels["Save provider"] : "Save provider",
        }),
      );
      await waitFor(() => expect(writes).toHaveLength(1));
      expect(writes[0]!.method).toBe("PUT");
      expect(writes[0]!.body.apiKey).toBeUndefined();
      expect(
        screen.queryByText(
          locale === "ru"
            ? russianLabels["Enter an API key."]
            : "Enter an API key.",
        ),
      ).toBeNull();
    });
  }
