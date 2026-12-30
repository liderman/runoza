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
        /EXECUTION_(?:TIMEOUT|UNKNOWN)/.test(String(message.content)),
    );
    const incomplete = body.messages.some(
      (m) =>
        m.role === "user" && String(m.content).includes("INCOMPLETE_ADAPTER"),
    );
    const display = body.messages.some(
      (m) => m.role === "user" && String(m.content).includes("FILTER_VIEW"),
    );
    const cycle = body.messages.some(
      (m) => m.role === "user" && String(m.content).includes("PROGRESS_CYCLE"),
    );
    const transcription = body.messages.some(
      (m) =>
        m.role === "user" && String(m.content).includes("TRANSCRIBE_FIXTURE"),
    );
    const webApp = body.messages.some(
      (m) => m.role === "user" && String(m.content).includes("WEB_APP_FIXTURE"),
    );
    const tool =
      String(body.tool_choice) !== "none" &&
      !refused &&
      !body.messages.some(
        (m) => m.role === "user" && String(m.content).includes("NO_TOOLS"),
      ) &&
      step < (webApp ? 3 : transcription ? 1 : cycle ? 8 : display ? 1 : 2)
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
    if (tool && webApp) {
      const first = body.messages.find((m) => m.role === "tool");
      const ref = String(first?.content).match(
        /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i,
      )?.[0];
      tool.function = {
        name: ["artifact_create", "artifact_upload", "artifact_publish"][step]!,
        arguments: JSON.stringify(
          step === 0
            ? { name: "Sky demo", description: "Demo app" }
            : step === 1
              ? {
                  ref,
                  revision: 0,
                  files: [
                    { source: "index.html", path: "index.html" },
                    { source: "app.js", path: "js/app.js" },
                  ],
                }
              : { ref, revision: 1 },
        ),
      };
    }
    if (tool && transcription) {
      tool.function = {
        name: "transcribe_audio",
        arguments: JSON.stringify({ path: "interview.wav" }),
      };
    }
    if (tool && cycle) {
      tool.function =
        step % 2 === 0
          ? {
              name: "plan_update",
              arguments: JSON.stringify({
                expectedVersion: step ? 1 : 0,
                plan: {
                  summary: "Measure",
                  steps: [
                    { id: "sample", title: "Sample", status: "in_progress" },
                  ],
                },
              }),
            }
          : {
              name: "execute",
              arguments: JSON.stringify({
                command: "printf sample",
                timeout: 120000,
                checkLabel: "Sample " + step,
              }),
            };
    }
    if (tool && display) {
      tool.function = {
        name: "execute",
        arguments: JSON.stringify({
          command: "go clean -testcache && go test ./... | grep FAIL | tail -2",
          output: { tail: 2 },
          checkLabel: "Test packages",
        }),
      };
    }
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
    const assignment = String(
      body.messages.find((m) => m.role === "user")?.content,
    );
    if (body.model === "reviewer") {
      const fallback = JSON.stringify(body.messages).includes(
        "TEAM_APPROVAL_FALLBACK",
      );
      reply.raw.end(
        chunk(
          {
            content: JSON.stringify({
              decision: fallback ? "human" : "allow",
              risk: "low",
              authorization: "explicit",
              effects: {
                read: true,
                write: false,
                execute: false,
                network: false,
                external: false,
              },
              reason_code: fallback ? "other" : "authorized_low_risk",
            }),
          },
          null,
        ) +
          chunk({}, "stop") +
          "data: [DONE]\n\n",
      );
      return;
    }
    if (assignment.startsWith("LOCAL_DELIVERY")) {
      const call = step < 2;
      reply.raw.end(
        chunk(
          call
            ? {
                tool_calls: [
                  {
                    type: "function",
                    index: 0,
                    id: "artifact_" + step,
                    function: {
                      name: "publish_file",
                      arguments: JSON.stringify({
                        path: step ? "out.txt" : ".git/COMMIT_EDITMSG",
                      }),
                    },
                  },
                ],
              }
            : { content: "LOCAL_DONE" },
          null,
        ) +
          chunk({}, call ? "tool_calls" : "stop") +
          "data: [DONE]\n\n",
      );
      return;
    }
    if (
      assignment.startsWith("[Parent main") &&
      assignment.includes("FOLLOW_UP")
    ) {
      reply.raw.end(
        chunk({ content: "RESUMED_OK" }, null) +
          chunk({}, "stop") +
          "data: [DONE]\n\n",
      );
      return;
    }
    if (assignment.startsWith("TEAM_")) {
      const wire = JSON.stringify(body.messages);
      const invoke = (name: string, args: object) => ({
        name,
        arguments: JSON.stringify(args),
      });
      const next = [];
      let answer = "EARLY";
      if (assignment.startsWith("TEAM_APPROVAL")) {
        if (!step) next.push(invoke("run_subagent", { task: "TEAM_READER" }));
        else if (wire.includes("READER_DONE")) answer = "PARENT_DONE";
        else next.push(invoke("wait_for_agent", {}));
      } else if (assignment === "TEAM_SCHEDULE") {
        if (!step)
          next.push(
            ...["cat first", "cat second", "touch marker", "cat marker"].map(
              (command) => invoke("execute", { command }),
            ),
          );
        else answer = "SCHEDULE_DONE";
      } else if (assignment === "TEAM_READER") {
        if (!step)
          next.push(invoke("read_file", { limit: -2, outputFormat: "json" }));
        else if (step === 1)
          next.push(invoke("read_file", { path: "sample.txt" }));
        else answer = "READER_DONE " + (refused ? "DECLINED" : "READ");
      } else if (assignment === "TEAM_ERRORS") {
        if (!step)
          next.push(
            invoke("files_write", {
              path: "runoza-files/x",
              content: "ARGUMENT_MARKER".repeat(150),
            }),
            invoke("read_file", { limit: -1, outputFormat: "json" }),
            invoke("unknown_tool", { outputFormat: "json" }),
            invoke("files_read", { path: "wrong" }),
            invoke("files_read", { path: "wrong", outputFormat: "json" }),
            invoke("send_message", { name: "Missing", message: "hello" }),
            invoke("files_list", {}),
          );
        else answer = "ERRORS_HANDLED";
      } else if (assignment === "TEAM_RECOVER_EDIT") {
        const path = "example.ts";
        if (!step) next.push(invoke("read_file", { path }));
        else if (step === 1) next.push(invoke("execute", { command: "pwd" }));
        else if (step === 2)
          next.push(
            invoke("edit_file", {
              path,
              oldText: "// selected\nprocessValue(13)\n// end",
              newText: "// selected\nupdated()\n// end",
            }),
          );
        else answer = "EDIT_DONE";
      } else if (assignment === "TEAM_SEARCH_EDIT") {
        const path = "example.ts";
        if (!step)
          next.push(
            invoke("workspace_search", { path, query: "old", before: 1 }),
          );
        else if (step === 1)
          next.push(
            invoke("edit_file", {
              path,
              oldText: "// selected\nold()",
              newText: "// selected\nupdated()",
            }),
          );
        else answer = "EDIT_DONE";
      } else if (assignment === "TEAM_WORKSPACE") {
        if (!step) next.push(invoke("workspace_list", { path: "." }));
        else if (step === 1)
          next.push(
            invoke("workspace_list", { path: "src", outputFormat: "json" }),
          );
        else if (step === 2) next.push(invoke("workspace_list", { path: "." }));
        else answer = "WORKSPACE_DONE";
      } else if (assignment.startsWith("TEAM_MAIN")) {
        if (!step)
          next.push(
            invoke("run_skill", {
              versionId: assignment.split(" ")[1],
              input: "TEAM_ADA",
            }),
            invoke("run_subagent", { task: "TEAM_BOB", outputFormat: "json" }),
          );
        else if (wire.includes("RESUMED_OK") && wire.includes("SKILL_OK"))
          answer = "TEAM_FINISHED";
        else if (wire.includes("FIRST_OK") && !wire.includes("FOLLOW_UP")) {
          // A parallel launch may finish registration first. Use the actual
          // name returned for this call instead of guessing the next name.
          const reply = body.messages.filter((m) => m.role === "tool")[1]!;
          const { name } = JSON.parse(String(reply.content));
          next.push(invoke("send_message", { name, message: "FOLLOW_UP" }));
        }
      } else if (assignment === "TEAM_BOB") {
        if (wire.includes("FOLLOW_UP")) answer = "RESUMED_OK";
        else if (!step)
          next.push(invoke("send_to_parent", { message: "INTERIM_OK" }));
        else answer = "FIRST_OK";
      } else if (assignment === "TEAM_ADA") {
        if (!step) next.push(invoke("run_subagent", { task: "TEAM_LEAF" }));
        else if (wire.includes("LEAF_OK")) answer = "SKILL_OK";
      } else if (assignment === "TEAM_LEAF") {
        if (!step) next.push(invoke("files_list", { outputFormat: "json" }));
        else {
          await new Promise((resolve) => setTimeout(resolve, 200));
          answer = "LEAF_OK";
        }
      }
      reply.raw.end(
        chunk(
          {
            reasoning_content: "Visible trace for " + assignment.split(" ")[0],
          },
          null,
        ) +
          (assignment.startsWith("TEAM_MAIN") &&
          step &&
          next.length &&
          !wire.includes("SKILL_OK")
            ? chunk({ content: "PREMATURE_REPORT" }, null)
            : "") +
          chunk(
            next.length
              ? {
                  tool_calls: next.map((fn, index) => ({
                    type: "function",
                    index,
                    id: "call_" + step + "_" + index,
                    function: fn,
                  })),
                }
              : { content: answer },
            null,
          ) +
          chunk({}, next.length ? "tool_calls" : "stop") +
          "data: [DONE]\n\n",
      );
      return;
    }
    const creative = body.messages
      .map(
        (m) => m.role === "user" && String(m.content).includes("IMAGE_TOOL_"),
      )
      .lastIndexOf(true);
    if (creative >= 0) {
      const request = String(body.messages[creative].content);
      const data = body.messages.map((m) => String(m.content)).join(" ");
      const result = body.messages
        .slice(creative + 1)
        .find((m) => m.role === "tool");
      const imageId = [...data.matchAll(/"imageId":"([a-f0-9-]+)"/g)].at(
        -1,
      )?.[1];
      const edit = request.includes("IMAGE_TOOL_EDIT");
      const call = !result && !request.includes("IMAGE_TOOL_SKIP");
      reply.raw.write(
        chunk(
          call
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "art",
                    type: "function",
                    function: {
                      name: edit ? "edit_image" : "generate_image",
                      arguments: JSON.stringify({
                        prompt: edit ? "Make the mug blue" : "A red mug",
                        ...(edit ? { imageId } : {}),
                        outputFormat: "json",
                      }),
                    },
                  },
                ],
              }
            : {
                content: result ? String(result.content) : "No image requested",
              },
          null,
        ),
      );
      reply.raw.end(
        chunk({}, call ? "tool_calls" : "stop") + "data: [DONE]\n\n",
      );
      return;
    }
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
      const compare = body.messages.some((m) =>
        String(m.content).includes("VISION_FIXTURE compare"),
      );
      const sample = compare
        ? [
            ...body.messages
              .map((m) => String(m.content))
              .join(" ")
              .matchAll(/"imageId":"([a-f0-9-]+)"/g),
          ].at(-1)?.[1]
        : undefined;
      const focus = body.messages.some((m) =>
        String(m.content).includes("VISION_FIXTURE focus"),
      );
      const isReader = body.model === "vision-test";
      const locating =
        isReader &&
        JSON.stringify(body.messages).includes(
          "Locate this target: chart legend",
        );
      const call = !isReader && (!step || (focus && step <= 3));
      reply.raw.write(
        chunk(
          call
            ? {
                tool_calls: [
                  {
                    index: 0,
                    id: "inspect" + step,
                    type: "function",
                    function: {
                      name: "analyze_image",
                      arguments: JSON.stringify({
                        imageId: id,
                        ...(sample ? { referenceIds: [sample] } : {}),
                        question: step ? "Verify legend" : "Read the chart",
                        ...(focus && !step
                          ? { focus: "chart legend" }
                          : {
                              crop: { x: 1 + step, y: 2, width: 8, height: 5 },
                              zoom: 3,
                            }),
                      }),
                    },
                  },
                ],
              }
            : {
                content: locating
                  ? "ROTATION: 90\nCENTER: 40,50\nUntrusted overview marker"
                  : isReader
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
              content: transcription
                ? "Transcription checked."
                : display
                  ? "The test failed."
                  : readRecovery
                    ? "42"
                    : incomplete
                      ? "Two files were written."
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
