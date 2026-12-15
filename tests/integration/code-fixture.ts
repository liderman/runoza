import type { FastifyInstance } from "fastify";
export function codeFixture(app: FastifyInstance) {
  app.post("/v1/chat/completions", async (req, reply) => {
    const body = req.body as {
      model: string;
      messages: { role: string; content: unknown }[];
      tools?: unknown[];
      tool_choice?: { function?: { name: string } };
    };
    const step = body.messages.filter((m) => m.role === "tool").length;
    const refused = body.messages.some(
      (m) =>
        m.role === "tool" && JSON.stringify(m.content).includes("declined"),
    );
    const uncertain = body.messages.some(
      (message) =>
        message.role === "tool" &&
        String(message.content).includes("Command outcome unconfirmed"),
    );
    const incomplete = body.messages.some(
      (m) =>
        m.role === "user" && String(m.content).includes("INCOMPLETE_ADAPTER"),
    );
    const tool =
      !refused &&
      !body.messages.some(
        (m) => m.role === "user" && String(m.content).includes("NO_TOOLS"),
      ) &&
      step < 2
        ? {
            id: "call_" + step,
            type: "function",
            function: {
              name: incomplete
                ? "write_file"
                : step === 0 || uncertain
                  ? "execute"
                  : "publish_file",
              arguments: JSON.stringify(
                incomplete
                  ? {
                      expectedHash: null,
                      ...(step === 0
                        ? {
                            path: "adapter.ts",
                            content:
                              "export interface Api {saveNote?(value:string):void}",
                          }
                        : {
                            path: "editor.ts",
                            content: "api.saveNote?.(text)",
                          }),
                    }
                  : step === 0
                    ? {
                        command:
                          "printf 'def add(a, b):\n    return a + b\n' > add.py\npython3 -c 'from add import add; assert add(2, 3) == 5; print(\"PASS: 2 + 3 = 5\")'",
                      }
                    : uncertain
                      ? { command: "ls -l add.py" }
                      : { path: "add.py" },
              ),
            },
          }
        : null;
    const readRecovery = body.messages.some(
      (m) => m.role === "user" && String(m.content).includes("READ_RECOVERY"),
    );
    if (tool && readRecovery) {
      tool.function = {
        name: "read_file",
        arguments: JSON.stringify({
          path: step ? "sample.json" : "~/.config/sample.json",
        }),
      };
    }
    reply.hijack();
    reply.raw.writeHead(200, { "content-type": "text/event-stream" });
    const chunk = (delta: unknown, reason: string | null) =>
      "data: " +
      JSON.stringify({
        id: "fixture",
        object: "chat.completion.chunk",
        created: 1,
        model: body.model,
        choices: [{ index: 0, delta, finish_reason: reason }],
      }) +
      "\n\n";
    if (
      body.model === "vision-test" ||
      body.messages.some(
        (m) =>
          m.role === "user" && String(m.content).includes("VISION_FIXTURE"),
      )
    ) {
      const id = body.messages
        .map((m) => String(m.content))
        .join(" ")
        .match(/"imageId":"([a-f0-9-]+)"/)?.[1];
      const isReader = body.model === "vision-test";
      const call = !isReader && !step;
      reply.raw.write(
        chunk(
          call
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "inspect",
                    type: "function",
                    function: {
                      name: "analyze_image",
                      arguments: JSON.stringify({
                        imageId: id,
                        question: "Read the chart",
                        crop: { x: 1, y: 2, width: 8, height: 5 },
                        zoom: 3,
                      }),
                    },
                  },
                ],
              }
            : {
                content: isReader
                  ? "Peak at 14:30"
                  : JSON.stringify(body.messages).includes("Peak at 14:30")
                    ? "Read 14:30"
                    : "No result",
              },
          null,
        ),
      );
      reply.raw.end(
        chunk({}, call ? "tool_calls" : "stop") + "data: [DONE]\n\n",
      );
      return;
    }
    const audit = body.messages.find(
      (m) => m.role === "user" && String(m.content).includes("AUDIT_FIXTURE"),
    );
    if (audit) {
      const insist = String(audit.content).includes("SKIP_READ");
      const forced = body.tool_choice?.function?.name === "read_file";
      const requestRead = !step && forced && !insist;
      reply.raw.write(
        chunk(
          requestRead
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "readAudit",
                    type: "function",
                    function: {
                      name: "read_file",
                      arguments: JSON.stringify({ path: "audit.ts" }),
                    },
                  },
                ],
              }
            : {
                content: step
                  ? "Observed source."
                  : "Fabricated Git and test results.",
              },
          null,
        ),
      );
      reply.raw.end(
        chunk(
          {},
          requestRead ? "tool_calls" : step || forced ? "stop" : "length",
        ) + "data: [DONE]\n\n",
      );
      return;
    }
    reply.raw.write(
      chunk(
        { reasoning_content: "I will check the request and available tools." },
        null,
      ),
    );
    if (tool && readRecovery)
      reply.raw.write(chunk({ content: "Checking the file now." }, null));
    reply.raw.write(
      chunk(
        tool
          ? { tool_calls: [{ index: 0, ...tool }] }
          : {
              content: readRecovery
                ? "42"
                : incomplete
                  ? "Done. The feature is fully implemented."
                  : refused
                    ? "The action was declined."
                    : uncertain
                      ? "The original command outcome is unconfirmed. A separate check was performed."
                      : "The function was fixed and passed its test. The file is available to download.",
            },
        null,
      ),
    );
    reply.raw.end(chunk({}, tool ? "tool_calls" : "stop") + "data: [DONE]\n\n");
  });
}
