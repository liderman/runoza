import {
  computerTools,
  isComputerTool,
  validComputerInput,
} from "@runoza/contracts";
import { validWindowElement, windowObservationValid } from "./device-scope.ts";

type Observation = { tool: string; output: string };
type FunctionDef = {
  name: string;
  parameters?: { properties?: Record<string, object> };
};
type Entry = FunctionDef & { function?: FunctionDef };
const observations = new Set([
  "computer_snapshot",
  "computer_find",
  "computer_wait",
  "computer_view",
  "computer_screenshot",
]);

// Advertise only targets in the most recent, single-use observation. Model
// schemas are guidance. The database and native driver independently recheck.
export class WindowTools {
  private latest?: Observation;
  verifiedFill = false;
  private choices = new Map<string, boolean>();
  acceptsWindow(tool: "computer_select" | "computer_launch", id: string) {
    return this.choices.get(id) === (tool === "computer_launch");
  }
  private awaitingObservation = false;
  private misses = 0;
  private stalled = new Map<string, number>();

  private consecutive = 0;
  stop?:
    | "interrupted"
    | "noProgress"
    | "uncertain"
    | "stale"
    | "screen"
    | "declined"
    | "expired"
    | "accessibility"
    | "access"
    | "restart";
  get refreshing() {
    return this.misses > 0 && !this.latest && !this.stop;
  }
  record(tool: string, failed: boolean, output: string) {
    if (!isComputerTool(tool) || this.stop) return;
    this.latest = undefined;
    if (!failed && tool === "computer_request_access")
      this.awaitingObservation = true;
    if (!failed && observations.has(tool)) this.awaitingObservation = false;
    if (
      tool === "computer_request_access" ||
      tool === "computer_launch" ||
      tool === "computer_select"
    )
      this.verifiedFill = false;
    if (
      tool === "computer_request_access" ||
      tool === "computer_launch" ||
      tool === "computer_windows"
    )
      this.choices.clear();
    if (tool === "computer_windows" && !failed) {
      try {
        const { windows } = JSON.parse(output);
        if (!Array.isArray(windows)) return;
        for (const { id, launch = false } of windows) {
          if (
            !validComputerInput("computer_select", { id }) ||
            typeof launch !== "boolean" ||
            this.choices.has(id)
          ) {
            this.choices.clear();
            return;
          }
          this.choices.set(id, launch);
        }
      } catch {
        this.choices.clear();
      }
      return;
    }
    if (failed) {
      const code = output.split(/[.\s]/u, 1)[0];
      if (code === "COMPUTER_USER_SWITCH") this.stop = "interrupted";
      else if (
        [
          "COMPUTER_ACTION_UNKNOWN",
          "EXECUTION_UNKNOWN",
          "EXECUTION_TIMEOUT",
        ].includes(code)
      ) {
        // Old observations cannot establish the effect. Leave the error
        // visible and allow the model to inspect the new window state.
        this.verifiedFill = false;
        this.choices.clear();
      } else if (code === "COMPUTER_SCREEN_RESTART") this.stop = "restart";
      else if (
        code === "COMPUTER_SCREEN_DECLINED" ||
        code === "COMPUTER_ACCESS_DECLINED"
      )
        this.stop = "declined";
      else if (code === "COMPUTER_SCREEN_PERMISSION") this.stop = "screen";
      else if (code === "COMPUTER_SESSION_EXPIRED") this.stop = "expired";
      else if (code === "COMPUTER_ACCESSIBILITY_REQUIRED")
        this.stop = "accessibility";
      else if (code === "COMPUTER_ACCESS_DENIED") this.stop = "access";
      else if (
        [
          "COMPUTER_STALE_SNAPSHOT",
          "COMPUTER_FOCUS_REQUIRED",
          "COMPUTER_UNSUPPORTED",
          "COMPUTER_INPUT_INVALID",
        ].includes(code ?? "")
      ) {
        // Reading again, switching tool names and changing UUIDs do not by
        // themselves mean progress. Never replay a mutation on a new ref.
        if (++this.misses >= 3) this.stop = "stale";
      }
    } else if (observations.has(tool)) {
      this.latest = { tool, output };
    } else if (
      "snapshot" in computerTools[tool].parameters.properties &&
      tool !== "computer_read" &&
      tool !== "computer_focus_element"
    ) {
      this.misses = 0;
    }
    if (failed || observations.has(tool)) return;
    try {
      const data = JSON.parse(output);
      if (!data.effect) return;
      if (
        tool === "computer_fill" &&
        data.effect === "valueVerified" &&
        data.fileDialog !== "path"
      )
        this.verifiedFill = true;
      if (data.snapshot && Array.isArray(data.elements))
        this.latest = { tool, output };
      if (
        tool === "computer_focus" ||
        tool === "computer_focus_element" ||
        tool === "computer_wheel" ||
        tool === "computer_scroll"
      )
        return;
      if (data.effect === "unknown" || data.effect === "unchanged") {
        const target = JSON.stringify([
          data.windowScope,
          data.targetRole,
          data.targetName,
          data.beforeState,
        ]);
        const n = (this.stalled.get(target) ?? 0) + 1;
        this.stalled.set(target, n);
        if (
          data.effect === "unknown" ||
          ["Enter", "Shift+Enter", "Meta+Enter", "Space"].includes(data.key) ||
          /^(?:computer_fill|computer_type|computer_drag)$/.test(tool) ||
          /send|save|delete|pay|publish|отправ|сохран|удал|оплат/iu.test(
            data.targetName ?? "",
          )
        ) {
          this.stop = "uncertain";
        } else if (n >= 2 || ++this.consecutive >= 3) this.stop = "noProgress";
        this.latest = undefined;
      } else if (
        ["selected", "menuOpened", "valueVerified", "changed"].includes(
          data.effect,
        )
      ) {
        this.consecutive = 0;
        this.stalled.clear();
      }
    } catch {
      /* Legacy driver response. */
    }
  }
  restrict(tools: Entry[]) {
    const previous = this.latest;
    let pathEntry = false;
    let snapshot: string | undefined,
      frontmost: boolean | undefined,
      elements: Array<Record<string, unknown> & { ref: number }> = [];
    if (previous)
      try {
        const row = JSON.parse(previous.output);
        if (typeof row.snapshot === "string") {
          snapshot = row.snapshot;
          frontmost = row.frontmost;
          pathEntry = row.fileDialog === "path";
          if (Array.isArray(row.elements))
            elements = row.elements.filter(
              (e: { ref: number }) =>
                Number.isInteger(e?.ref) && e.ref >= 1 && e.ref <= 120,
            );
        }
      } catch {
        /* No valid target in a truncated or compacted result. */
      }
    return tools.flatMap<Entry>((entry) => {
      const def = entry.function ?? entry;
      const name = def.name;
      if (!isComputerTool(name)) return [entry];
      if (this.awaitingObservation && name === "computer_request_access")
        return [];
      if (name === "computer_select" || name === "computer_launch") {
        const ids = [...this.choices.keys()].filter((id) =>
          this.acceptsWindow(name, id),
        );
        if (!ids.length) return [];
        const scoped = {
          ...def,
          parameters: {
            ...def.parameters,
            properties: {
              ...def.parameters?.properties,
              id: {
                ...def.parameters?.properties?.id,
                type: "string",
                enum: ids,
              },
            },
          },
        };
        return [entry.function ? { ...entry, function: scoped } : scoped];
      }
      const schema = computerTools[name].parameters.properties;
      if (!("snapshot" in schema)) return [entry];
      if (!snapshot || (frontmost === false && name !== "computer_read"))
        return [];
      // Go to Folder accepts a complete value via AX, then a single
      // confirmation or dismissal. Typing into the host can miss the sheet.
      if (
        pathEntry &&
        !["computer_fill", "computer_key", "computer_read"].includes(name)
      )
        return [];
      const matching =
        "ref" in schema
          ? elements
              .filter(
                (e) =>
                  (!pathEntry || (e.pathField && e.focused)) &&
                  validWindowElement(name, e),
              )
              .map((e) => e.ref)
          : undefined;
      if (
        matching
          ? !matching.length
          : !windowObservationValid(name, { snapshot }, previous)
      )
        return [];
      const properties = def.parameters?.properties;
      if (!properties) return [entry];
      const actions =
        name === "computer_action" && schema.action && "enum" in schema.action
          ? schema.action.enum.filter((value) =>
              elements.some(
                (e) =>
                  matching?.includes(e.ref) &&
                  Array.isArray(e.actions) &&
                  e.actions.includes(value),
              ),
            )
          : undefined;
      if (actions && !actions.length) return [];
      const scoped = {
        ...def,
        parameters: {
          ...def.parameters,
          properties: {
            ...properties,
            snapshot: {
              ...properties.snapshot,
              type: "string",
              enum: [snapshot],
            },
            ...(pathEntry && name === "computer_key"
              ? { key: { type: "string", enum: ["Enter", "Escape"] } }
              : {}),
            ...(actions
              ? {
                  action: {
                    ...properties.action,
                    type: "string",
                    enum: actions,
                  },
                }
              : {}),
            ...(matching
              ? { ref: { ...properties.ref, type: "integer", enum: matching } }
              : {}),
          },
        },
      };
      return [entry.function ? { ...entry, function: scoped } : scoped];
    });
  }
  notice(ru: boolean) {
    switch (this.stop) {
      case "interrupted":
        return ru
          ? "Ввод приостановлен. Активно другое окно. Вернитесь в нужное приложение и напишите «Продолжи»."
          : "Input paused because another window is active. Return to the shared window and say “Continue”.";
      case "uncertain":
        return ru
          ? "Действие могло выполниться, но результат не подтверждён. Повторять его не буду. Проверьте состояние окна."
          : "The action may have taken effect. I stopped to avoid repeating it. Check the window before continuing.";
      case "noProgress":
        return ru
          ? "После повторной проверки окно не изменилось. Остановился, чтобы не повторять действие."
          : "The window did not change after a second check. I stopped instead of repeating the action.";
      case "stale":
        return ru
          ? "Остановился, чтобы не повторять неудачные действия. Не удалось подтвердить нужный элемент в текущем окне. Откройте нужный раздел и напишите «Продолжи». Я заново проверю окно."
          : "I stopped after repeated attempts to locate a valid control. Open the target section and say “Continue” to inspect it again.";
      case "restart":
        return ru
          ? "Для просмотра окна нужен доступ к записи экрана. Разрешите его в macOS. После перезапуска откройте этот чат и нажмите «Продолжить». Я заново запрошу доступ к приложению и проверю его состояние."
          : "Window images require Screen Recording. Allow it in macOS, then return to this chat after restarting and select Continue. I’ll request app access again and check the current state.";
      case "screen":
        return ru
          ? "Для снимка окна требуется запись экрана. Проверьте разрешение Runóza в настройках macOS и перезапустите приложение, если потребуется. Затем напишите «Продолжи»."
          : "Window images require Screen Recording. Check Runóza’s permission in macOS, restart if necessary, then say “Continue”.";
      case "declined":
        return ru
          ? "Доступ не предоставлен. Я остановился и не буду повторять запрос."
          : "Access was declined. I stopped without requesting it again.";
      case "expired":
        return ru
          ? "Истекли 15 минут доступа к окну. Напишите «Продолжи», чтобы заново подключить приложение и проверить его состояние."
          : "The 15-minute window sharing session expired. Say “Continue” to reconnect and inspect the app again.";
      case "access":
        return ru
          ? "Нет доступа к окну. Подключите окно в Runóza и напишите «Продолжи»."
          : "Window access is unavailable. Share the window in Runóza and say “Continue”.";
      case "accessibility":
        return ru
          ? "Не удаётся подключиться к окну. Проверьте универсальный доступ для Runóza и напишите «Продолжи», чтобы заново подключить приложение."
          : "Window access is unavailable. Check Accessibility for Runóza and say “Continue” to reconnect.";
    }
  }
}

// Compact only the provider copy. Keep the durable journal, tool pairing,
// non-window tools, user corrections and the two latest observations intact.
type WireMessage = {
  role?: string;
  tool_calls?: { id?: string; function?: { name?: string } }[];
  tool_call_id?: string;
  content?: unknown;
};
import { decodeObservation } from "./tool-output.ts";
export function compactWindowMessages(messages: WireMessage[]) {
  const calls = new Set<string>();
  for (const m of messages) {
    if (m.role !== "assistant" || !Array.isArray(m.tool_calls)) continue;
    for (const c of m.tool_calls)
      if (c.id && c.function?.name?.startsWith("computer_")) calls.add(c.id);
  }
  let remaining = 2;
  let beforeWrite = false;
  let foundWrite = false;
  const result = messages.slice();
  for (let i = result.length - 1; i >= 0; i--) {
    const m = result[i]!;
    if (m.role !== "tool" || !m.tool_call_id || !calls.has(m.tool_call_id))
      continue;
    let summary = "";
    let historical: string | undefined;
    if (typeof m.content === "string") {
      try {
        const data = decodeObservation(m.content);
        if (!data?.snapshot) continue;
        // A later read can contain our own result. Keep the numerical inputs
        // preceding the last verified edit, never its expired IDs or refs.
        if (beforeWrite) {
          beforeWrite = false;
          if (Array.isArray(data.elements)) {
            const inputs = data.elements
              .flatMap((e: Record<string, unknown>) => {
                const label = e?.placeholder || e?.title || e?.label;
                return e?.role === "AXTextField" &&
                  e.fill === true &&
                  !e.moreText &&
                  typeof label === "string" &&
                  label.length <= 60 &&
                  typeof e.value === "string" &&
                  /^-?\d{1,12}([.,]\d{1,6})?$/.test(e.value)
                  ? [{ label, value: e.value }]
                  : [];
              })
              .slice(0, 12);
            if (inputs.length)
              historical = JSON.stringify({ beforeLastVerifiedEdit: inputs });
          }
        }
        if (!foundWrite && data.effect === "valueVerified") {
          foundWrite = true;
          beforeWrite = true;
        }
        if (data.effect)
          summary = " Last effect: " + String(data.effect).slice(0, 40);
      } catch {
        continue;
      }
    }
    if (--remaining >= 0) continue;
    if (typeof m.content === "string" && m.content.length < 700) continue;
    result[i] = {
      ...m,
      content:
        "[Older Mac observation expired. Use current controls or request a fresh observation.]" +
        summary +
        (historical ? " Historical values only. " + historical : ""),
    };
  }
  return result;
}
