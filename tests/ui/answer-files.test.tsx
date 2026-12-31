import { answerFiles as ruFixture } from "./ru-locales.ts";
import { test, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@gravity-ui/uikit";
import type { ChatMessage, FileView } from "@runoza/contracts";
import { createIdentityClient } from "../../packages/api-client/src/index";
import {
  AnswerFiles,
  AnswerText,
  localPath,
  resultGroups,
  type AnswerPart,
} from "../../packages/app/src/AnswerFiles";
import { workspaceBlob } from "../../packages/app/src/workspace-download";
afterEach(() => vi.restoreAllMocks());
const api = createIdentityClient("https://example.test");
const location = { api, desktopId: null, conversationId: "chat" };
const file = (id: string): FileView => ({
  id,
  name: "map.png",
  size: 1200,
  mediaType: "application/octet-stream",
  status: "ready",
  readable: false,
  projectId: null,
  sha256: id,
});
const message: ChatMessage = {
  id: "answer",
  role: "assistant",
  parent_id: null,
  content: "Before ![Map](map.png) [Save](./map.png) After",
  created_at: "",
  attachments: [file("old"), file("new"), file("new")],
};
test("real markdown uses the newest saved PNG for preview and download, without touching code", async () => {
  const part: AnswerPart = {
    type: "runoza-answer",
    data: {
      text:
        message.content +
        " [Notes](runoza-files/notes.txt) [Source](#source-1)\n\n`![Raw](map.png)`",
      message,
      location,
      locale: "en",
      onCitation: vi.fn(),
    },
  };
  const view = render(
    <ThemeProvider theme="dark">
      <AnswerText part={part} />
      <AnswerFiles
        message={message}
        location={location}
        locale="en"
        latest={new Map([["map.png", "answer"]])}
      />
    </ThemeProvider>,
  );
  const img = await screen.findByRole("img", { name: "Map" });
  expect(img.getAttribute("src")).toContain("/files/new/content?inline=1");
  expect(view.container.querySelectorAll("img")).toHaveLength(1);
  expect(screen.getByText("![Raw](map.png)")).toBeTruthy();
  const urls: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    urls.push(this.href);
  });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() =>
    expect(urls).toEqual(["https://example.test/api/v1/files/new/content"]),
  );
  fireEvent.click(screen.getByText("Notes"));
  expect(urls[1]).toBe(
    "https://example.test/api/v1/conversations/chat/agent-file?path=runoza-files%2Fnotes.txt",
  );
  fireEvent.click(screen.getByText("Source"));
  expect(part.data.onCitation).toHaveBeenCalledOnce();
  expect(resultGroups(message).get("map.png")).toHaveLength(2);
  expect(screen.getByText("Previous versions · 1")).toBeTruthy();
});
test("An inline image never hides other generated images", async () => {
  const more = {
    ...message,
    attachments: [
      ...message.attachments!,
      { ...file("next"), name: "edited.png" },
    ],
  };
  render(
    <ThemeProvider theme="light">
      <AnswerFiles
        message={more}
        location={location}
        locale="en"
        latest={new Map()}
      />
    </ThemeProvider>,
  );
  const img = await screen.findByRole("img", { name: "edited.png" });
  expect(img.getAttribute("src")).toContain("/files/next/content?inline=1");
  expect(screen.getAllByRole("img")).toHaveLength(1);
});
test("local links reject traversal, external URLs and malformed escapes", () => {
  expect(localPath("sandbox:/mnt/data/a%20b.pdf")).toBe("a b.pdf");
  for (const bad of [
    "../x",
    "%2e%2e/x",
    "//remote",
    "https://host/name",
    "%",
    "/etc/passwd",
    "data:image/svg+xml",
  ])
    expect(localPath(bad)).toBeUndefined();
});
test("file pages cannot mix revisions or workspace targets", async () => {
  const request = vi
    .spyOn(api, "request")
    .mockResolvedValueOnce({
      base64: btoa("a".repeat(1048576)),
      size: 1048577,
      version: "a",
    })
    .mockResolvedValueOnce({ base64: btoa("b"), size: 1048577, version: "b" });
  await expect(workspaceBlob(location, "file.bin")).rejects.toThrow(
    "FILE_CONFLICT",
  );
  await expect(
    workspaceBlob(location, "file.bin", {
      desktopId: "other",
      sha256: "",
      size: 2,
      path: "file.bin",
    }),
  ).rejects.toThrow("WORKSPACE_UNAVAILABLE");
  expect(request).toHaveBeenCalledTimes(2);
});

test("published artifact URLs are clickable even as plain text, but code stays literal", async () => {
  const link = "https://example.test/a/report-0123456789abcdefabcd/";
  render(
    <ThemeProvider theme="light">
      <AnswerText
        part={{
          type: "runoza-answer",
          data: {
            text: link + "\n\n`" + link + "`",
            message,
            location,
            locale: "en",
            onCitation: vi.fn(),
          },
        }}
      />
    </ThemeProvider>,
  );
  const anchor = await screen.findByRole("link");
  expect(anchor.getAttribute("href")).toBe(link);
  expect(anchor.getAttribute("target")).toBe("_blank");
  expect(screen.getAllByRole("link")).toHaveLength(1);
});
test("inline previews enlarge without downloading and can be saved and closed", async () => {
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  render(
    <ThemeProvider theme="dark">
      <AnswerText
        part={{
          type: "runoza-answer",
          data: {
            text: message.content,
            location,
            message,
            locale: "ru",
            onCitation: vi.fn(),
          },
        }}
      />
    </ThemeProvider>,
  );
  const image = await screen.findByRole("img", { name: "Map" });
  fireEvent.click(image);
  expect(await screen.findByRole("dialog", { name: "Map" })).toBeTruthy();
  expect(click).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: ruFixture.saveImage }));
  expect(click).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: ruFixture.close }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

const htmlMessage = {
  ...message,
  content: "[View](site.html)",
  attachments: [{ ...file("html"), name: "site.html" }],
};
test("HTML links use the embedded browser and offer external viewing and download", async () => {
  const previewHtml = vi.fn();
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});
  vi.stubGlobal("runozaDesktop", { browser: { previewHtml } });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("<h1>Test</h1>")),
  );
  try {
    render(
      <ThemeProvider theme="light">
        <AnswerText
          part={{
            type: "runoza-answer",
            data: {
              text: htmlMessage.content,
              location,
              message: htmlMessage,
              locale: "en",
              onCitation: vi.fn(),
            },
          }}
        />
      </ThemeProvider>,
    );
    const link = await screen.findByText("View");
    fireEvent.click(link);
    await waitFor(() =>
      expect(previewHtml).toHaveBeenCalledWith("chat", "<h1>Test</h1>", false),
    );
    fireEvent.contextMenu(link);
    expect(
      await screen.findByRole("menuitem", { name: "Open in embedded browser" }),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Open in system browser" }),
    );
    await waitFor(() =>
      expect(previewHtml).toHaveBeenCalledWith("chat", "<h1>Test</h1>", true),
    );
    expect(click).not.toHaveBeenCalled();
    fireEvent.contextMenu(link);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Download" }));
    expect(click).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
test("web opens HTML in a sandbox in a separate tab", async () => {
  const doc = document.implementation.createHTMLDocument();
  const tab = { document: doc, opener: window };
  vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("<h1>Test</h1>")),
  );
  try {
    render(
      <ThemeProvider theme="dark">
        <AnswerFiles
          location={location}
          message={htmlMessage}
          latest={new Map()}
          locale="en"
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open · site.html" }));
    await waitFor(() =>
      expect(doc.querySelector("iframe")?.srcdoc).toContain("<h1>Test</h1>"),
    );
    expect(doc.querySelector("iframe")?.getAttribute("sandbox")).toBe("");
    expect(tab.opener).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

test("answer Markdown preserves formatting without author-supplied HTML or styles", () => {
  const part: AnswerPart = {
    type: "runoza-answer",
    data: {
      text: '**Formatted**\n\n[Notes](notes.txt){style="color:red"}\n\n<span style="color:red">raw</span>\n\n![External](https://example.test/map.png)',
      message,
      location,
      locale: "en",
      onCitation: vi.fn(),
    },
  };
  const view = render(
    <ThemeProvider theme="dark">
      <AnswerText part={part} />
    </ThemeProvider>,
  );
  expect(view.container.querySelector("strong")?.textContent).toBe("Formatted");
  expect(screen.getByRole("link", { name: "Notes" }).getAttribute("href")).toBe(
    "notes.txt",
  );
  expect(view.container.textContent).toContain(
    '<span style="color:red">raw</span>',
  );
  expect(
    view.container.querySelector(
      "a[style], span[style], style, img, iframe, svg",
    ),
  ).toBeNull();
});
