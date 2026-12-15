import { test, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@gravity-ui/uikit";
import { MessageList } from "@gravity-ui/aikit";
import { createIdentityClient } from "../../packages/api-client/src/index";
import {
  TranscriptProvider,
  transcriptContent,
  transcriptRegistry,
  type ActionPart,
} from "../../packages/app/src/MessageTranscript";
import { AppDataProvider } from "../../packages/app/src/data-client";
import type { ChatMessage, ChatRun } from "../../packages/contracts/src/chat";
const message: ChatMessage = {
  id: "message",
  parent_id: null,
  role: "assistant",
  content: "First result. Final answer.",
  created_at: "2026-11-13T10:00:00Z",
  parts: [
    { id: "thought-1", type: "thinking", text: "Inspect the inputs." },
    {
      id: "tool-1",
      type: "tool",
      actionId: "action-1",
      snapshot: {
        id: "action-1",
        tool: "execute",
        input: "python3 inspect.py",
        status: "completed",
        output: "2 files",
        exit_code: 0,
        file_id: null,
      },
    },
    { id: "text-1", type: "text", text: "First result." },
    { id: "thought-2", type: "thinking", text: "Verify the result." },
    {
      id: "tool-2",
      type: "tool",
      actionId: "action-2",
      snapshot: {
        id: "action-2",
        tool: "execute",
        input: "python3 verify.py",
        status: "completed",
        output: "PASS",
        exit_code: 0,
        file_id: null,
      },
    },
    { id: "text-2", type: "text", text: "Final answer." },
  ],
};
for (const theme of ["light", "dark"] as const)
  for (const locale of ["ru", "en"] as const)
    test(`${theme}/${locale}: ordered message keeps tools between text and reasoning, frozen tools cannot run`, async () => {
      const content = transcriptContent(message, undefined, locale);
      expect(Array.isArray(content) && content.map((p) => p.type)).toEqual([
        "runoza-tools",
        "text",
      ]);
      const api = createIdentityClient(
        "http://transcript-fixture.test",
        async () => {
          throw Error("Frozen history must never request execution");
        },
      );
      render(
        <ThemeProvider theme={theme}>
          <TranscriptProvider api={api} runs={[]} locale={locale}>
            <MessageList<ActionPart>
              messages={[{ id: message.id, role: "assistant", content }]}
              messageRendererRegistry={transcriptRegistry}
              thinkingMessageView="grouped"
              status="ready"
              scrollMode="external"
            />
          </TranscriptProvider>
        </ThemeProvider>,
      );
      expect(
        screen.getByText("First result.").closest("[hidden]"),
      ).not.toBeNull();
      expect(screen.getByText("Final answer.")).toBeTruthy();
      expect(
        screen.queryByText("Провайдер не передал текст рассуждений."),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: /Allow|Разрешить/ }),
      ).toBeNull();
      const user = userEvent.setup();
      await user.click(
        screen.getAllByRole("button", {
          name: locale === "ru" ? "Ход работы" : "Work done",
        })[0]!,
      );
      await user.click(
        screen.getAllByRole("button", {
          name: locale === "ru" ? "Команды · 1" : "Commands · 1",
        })[0]!,
      );
      await user.click(
        screen.getByRole("button", { name: /python3 inspect.py/ }),
      );
      expect(await screen.findAllByText("python3 inspect.py")).not.toHaveLength(
        0,
      );
      expect(screen.getByText("2 files")).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: /python3 verify.py/ }),
      ).toBeNull();
    });

test("70 MCP calls and interleaved reasoning collapse into one group without losing the final answer", async () => {
  const parts: NonNullable<ChatMessage["parts"]> = [];
  for (let i = 0; i < 70; i++) {
    parts.push({ id: `reason-${i}`, type: "thinking", text: `Inspect ${i}` });
    parts.push({
      id: `progress-${i}`,
      type: "text",
      text: `Checking source ${i}.`,
    });
    parts.push({
      id: `tool-${i}`,
      type: "tool",
      actionId: `a-${i}`,
      snapshot: {
        id: `a-${i}`,
        tool: "mcp_call",
        input: JSON.stringify({
          tool: "get_states",
          arguments: { fixture: i },
        }),
        status: "completed",
        output: `Result ${i}`,
        exit_code: null,
        file_id: null,
      },
    });
  }
  parts.push({
    id: "final",
    type: "text",
    text: "The full audit is complete.",
  });
  const api = createIdentityClient("http://frozen.test", async () => {
    throw Error("Frozen history must not call the server");
  });
  render(
    <ThemeProvider theme="dark">
      <TranscriptProvider api={api} runs={[]} locale="en">
        <MessageList<ActionPart>
          messages={[
            {
              id: "long",
              role: "assistant",
              content: transcriptContent(
                { ...message, parts },
                undefined,
                "en",
              ),
            },
          ]}
          messageRendererRegistry={transcriptRegistry}
          status="ready"
          scrollMode="external"
        />
      </TranscriptProvider>
    </ThemeProvider>,
  );
  const group = screen.getByRole("button", { name: "Work done" });
  expect(group.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: /MCP · get_states/ })).toBeNull();
  expect(screen.getByText("The full audit is complete.")).toBeTruthy();
  await userEvent.setup().click(group);
  expect(screen.getAllByRole("button", { name: "MCP calls · 1" })).toHaveLength(
    70,
  );
  expect(screen.queryByRole("button", { name: /MCP · get_states/ })).toBeNull();
  await userEvent
    .setup()
    .click(screen.getAllByRole("button", { name: "MCP calls · 1" })[0]!);
  expect(screen.getByRole("button", { name: /MCP · get_states/ })).toBeTruthy();
});

test("streaming keeps the heading and an open batch stable through approval and commentary", async () => {
  const snapshot = message.parts![1]!;
  if (snapshot.type !== "tool" || !snapshot.snapshot) throw Error("fixture");
  const calls = [
    snapshot,
    {
      ...snapshot,
      id: "read",
      actionId: "read",
      snapshot: {
        ...snapshot.snapshot,
        id: "read",
        tool: "read_file",
        input: '{"path":"src/config.ts"}',
      },
    },
  ];
  const run: ChatRun = {
    id: "run",
    conversation_id: "chat",
    user_message_id: "user",
    assistant_message_id: message.id,
    status: "running",
    mode: "code",
    model: "fixture",
    provider_id: "provider",
    seq: 1,
    error_code: null,
    usage: null,
  };
  const api = createIdentityClient("http://fixture.test", async () =>
    Response.json({
      actions: calls.map((part) => part.snapshot),
      canApprove: false,
    }),
  );
  function renderStream(text: string, answer?: string, current = run) {
    const parts: NonNullable<ChatMessage["parts"]> = [
      { id: "thought", type: "thinking", text },
      ...calls,
      ...(answer
        ? [{ id: "answer", type: "text" as const, text: answer }]
        : []),
    ];
    return (
      <ThemeProvider theme="dark">
        <AppDataProvider>
          <TranscriptProvider api={api} runs={[current]} locale="en">
            <MessageList<ActionPart>
              messages={[
                {
                  id: message.id,
                  role: "assistant",
                  content: transcriptContent(
                    { ...message, parts },
                    current,
                    "en",
                  ),
                },
              ]}
              messageRendererRegistry={transcriptRegistry}
              scrollMode="external"
              status="streaming"
            />
          </TranscriptProvider>
        </AppDataProvider>
      </ThemeProvider>
    );
  }
  const view = render(renderStream("Check"));
  const summary = screen.getByRole("button", { name: "Working…" });
  expect(summary.getAttribute("aria-expanded")).toBe("true");
  const group = screen.getByRole("button", {
    name: "Commands · File reads · 2",
  });
  expect(group.getAttribute("aria-expanded")).toBe("false");
  await userEvent.setup().click(group);
  expect(
    screen.getByRole("button", { name: /Read file · src\/config.ts/ }),
  ).toBeTruthy();
  view.rerender(renderStream("Check the fixture"));
  expect(screen.getByText("Check the fixture").closest("[hidden]")).toBeNull();
  expect(
    screen.getByRole("button", { name: /Read file · src\/config.ts/ }),
  ).toBeTruthy();
  view.rerender(
    renderStream("Check the fixture", "A preliminary result.", {
      ...run,
      code_state: "waiting_approval",
    }),
  );
  expect(screen.getByRole("button", { name: "Working…" })).toBe(summary);
  expect(summary.getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByRole("button", { name: "Work done" })).toBeNull();
  view.rerender(renderStream("Check the fixture", "The check is complete."));
  expect(screen.getByRole("button", { name: "Working…" })).toBe(summary);
  expect(
    screen.getByRole("button", { name: /Read file · src\/config.ts/ }),
  ).toBeTruthy();
  view.rerender(
    renderStream("Check the fixture", "The check is complete.", {
      ...run,
      status: "completed",
    }),
  );
  expect(
    screen
      .getByRole("button", { name: "Work done" })
      .getAttribute("aria-expanded"),
  ).toBe("false");
  expect(
    screen.getByText("The check is complete.").closest("[hidden]"),
  ).toBeNull();
});

import { filteredCheckNotice } from "../../packages/contracts/src/verification.ts";
for (const locale of ["ru", "en"] as const)
  test(
    locale + " skipped check is distinct from a failed command",
    async () => {
      const ru = locale === "ru";
      const cmd = "npm test | head";
      const content = transcriptContent(
        {
          ...message,
          parts: [
            {
              id: "check",
              type: "tool",
              actionId: "guard",
              snapshot: {
                id: "guard",
                tool: "execute",
                input: JSON.stringify({ command: cmd }),
                output: filteredCheckNotice,
                exit_code: null,
                file_id: null,
                status: "failed",
              },
            },
            { id: "final", type: "text", text: "Done" },
          ],
        },
        undefined,
        locale,
      );
      const api = createIdentityClient("http://frozen.test", async () => {
        throw Error("frozen");
      });
      render(
        <ThemeProvider theme={ru ? "dark" : "light"}>
          <TranscriptProvider api={api} runs={[]} locale={locale}>
            <MessageList<ActionPart>
              messages={[{ id: "check", role: "assistant", content }]}
              messageRendererRegistry={transcriptRegistry}
              thinkingMessageView="grouped"
              status="ready"
              scrollMode="external"
            />
          </TranscriptProvider>
        </ThemeProvider>,
      );
      const user = userEvent.setup();
      await user.click(
        screen.getAllByRole("button", {
          name: ru ? "Ход работы" : "Work done",
        })[0]!,
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? /не запущено: 1/ : /not run: 1/,
        }),
      );
      await user.click(
        screen.getByRole("button", {
          name: ru ? /Команда не запущена/ : /Command not run/,
        }),
      );
      expect(
        screen.getByText(ru ? /Runóza не запускала/ : /Runóza skipped/),
      ).toBeTruthy();
      expect(screen.queryByText(filteredCheckNotice)).toBeNull();
      expect(screen.queryByText(JSON.stringify({ command: cmd }))).toBeNull();
    },
  );

for (const locale of ["ru", "en"] as const)
  test(
    locale +
      " text-only runs expose recovery progress and attempts after failure",
    async () => {
      const ru = locale === "ru";
      const run: ChatRun = {
        id: "run",
        conversation_id: "chat",
        user_message_id: "u",
        assistant_message_id: message.id,
        status: "running",
        mode: "code",
        model: "fixture",
        provider_id: "p",
        seq: 1,
        generation_calls: 3,
        recovery_count: 2,
        max_agent_steps: 64,
        error_code: null,
        usage: null,
      };
      const api = createIdentityClient("http://fixture.test", async (url) =>
        Response.json(
          String(url).includes("/attempts")
            ? {
                attempts: [
                  {
                    id: "attempt",
                    ordinal: 3,
                    kind: "continuation",
                    status: "failed",
                    error_code: "OUTPUT_LIMIT",
                    output_limit: 8192,
                  },
                ],
                used: 3,
                limit: 64,
                nextOffset: null,
              }
            : { actions: [], canApprove: false },
        ),
      );
      function tree(current: ChatRun) {
        const content = transcriptContent(
          {
            ...message,
            content: "Saved answer",
            parts: [{ type: "text", text: "Saved answer", id: "answer" }],
          },
          current,
          locale,
        );
        return (
          <ThemeProvider theme={ru ? "dark" : "light"}>
            <AppDataProvider>
              <TranscriptProvider api={api} runs={[current]} locale={locale}>
                <MessageList<ActionPart>
                  messages={[{ id: message.id, role: "assistant", content }]}
                  messageRendererRegistry={transcriptRegistry}
                  scrollMode="external"
                  status={current.status === "running" ? "streaming" : "ready"}
                />
              </TranscriptProvider>
            </AppDataProvider>
          </ThemeProvider>
        );
      }
      const view = render(tree(run));
      expect(
        screen.getByRole("button", {
          name: ru
            ? /Восстановление ответа · попытка 2/
            : /Recovering response · attempt 2/,
        }),
      ).toBeTruthy();
      view.rerender(
        tree({ ...run, status: "failed", error_code: "RECOVERY_LIMIT" }),
      );
      const user = userEvent.setup();
      await user.click(
        screen.getByRole("button", {
          name: ru ? /Ошибка выполнения/ : /Run error/,
        }),
      );
      await user.click(
        await screen.findByRole("button", {
          name: ru ? /Попытки модели: 3/ : /Model attempts: 3/,
        }),
      );
      expect(await screen.findByText(/8192/)).toBeTruthy();
      expect(screen.getByText("Saved answer")).toBeTruthy();
      view.rerender(
        tree({
          ...run,
          status: "completed",
          generation_calls: 1,
          recovery_count: 0,
        }),
      );
      expect(
        screen.getByRole("button", {
          name: ru ? /Ответ без инструментов/ : /Response without tools/,
        }),
      ).toBeTruthy();
    },
  );
