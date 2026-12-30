import userEvent from "@testing-library/user-event";
import { test, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "@gravity-ui/uikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import { Artifacts } from "../../packages/app/src/Artifacts";
import { createDataClient } from "../../packages/app/src/data-client";

test("artifact owners invite, revoke and confirm deletion while readers can only open or copy", async () => {
  const user = userEvent.setup();
  const sample = {
    name: "Sky",
    author: "Author",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-02",
    description: "A map",
    url: "https://example.org/a/sky-12345678901234567890/",
    visibility: "private",
    members: [] as { email: string; role: string }[],
  };
  const sites = [
    { ...sample, id: "one", role: "owner" },
    { ...sample, id: "two", role: "viewer", name: "Ocean" },
  ];
  const writes: unknown[] = [];
  const api = createIdentityClient(
    "https://example.org",
    async (url, options) => {
      const method = options?.method;
      if (method === "GET") return Response.json({ artifacts: sites });
      const body = options?.body ? JSON.parse(String(options.body)) : null;
      writes.push([new URL(String(url)).pathname, method, body]);
      if (method === "DELETE") sites.shift();
      else sites[0]!.members = body.role === "remove" ? [] : [body];
      return Response.json({ ok: true });
    },
  );
  const client = createDataClient();
  const view = render(
    <Provider theme="dark" lang="en">
      <QueryClientProvider client={client}>
        <Artifacts api={api} locale="en" userId="fixture" />
      </QueryClientProvider>
    </Provider>,
  );
  expect(await screen.findByText("Ocean")).toBeTruthy();
  expect(screen.getAllByRole("link", { name: "Open" })).toHaveLength(2);
  expect(screen.queryByLabelText("Delete Ocean")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Share" }));
  await user.type(
    await screen.findByPlaceholderText("Organization email"),
    "sky@example.org",
  );
  await user.click(screen.getByRole("button", { name: "Grant access" }));
  await user.click(await screen.findByRole("button", { name: "Revoke" }));
  await waitFor(() => expect(screen.queryByText("sky@example.org")).toBeNull());
  await user.keyboard("{Escape}");
  await user.click(screen.getByLabelText("Delete Sky"));
  expect(writes).toHaveLength(2);
  await user.click(await screen.findByRole("button", { name: "Delete" }));
  await waitFor(() => expect(screen.queryByText("Sky")).toBeNull());
  expect(writes).toEqual([
    [
      "/api/v1/artifacts/one/member",
      "PUT",
      { email: "sky@example.org", role: "viewer" },
    ],
    [
      "/api/v1/artifacts/one/member",
      "PUT",
      { email: "sky@example.org", role: "remove" },
    ],
    ["/api/v1/artifacts/one", "DELETE", null],
  ]);
  view.unmount();
  client.clear();
});
