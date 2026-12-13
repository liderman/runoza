import { computerTools, isComputerTool } from "@runoza/contracts";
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
  private misses = 0;
  stop?: "stale" | "screen" | "declined" | "access" | "restart";
  get refreshing() {
    return this.misses > 0 && !this.latest && !this.stop;
  }
  record(tool: string, failed: boolean, output: string) {
    if (!isComputerTool(tool) || this.stop) return;
    this.latest = undefined;
    if (failed) {
      const code = output.split(/[.\s]/u, 1)[0];
      if (code === "COMPUTER_SCREEN_RESTART") this.stop = "restart";
      else if (
        code === "COMPUTER_SCREEN_DECLINED" ||
        code === "COMPUTER_ACCESS_DECLINED"
      )
        this.stop = "declined";
      else if (code === "COMPUTER_SCREEN_PERMISSION") this.stop = "screen";
      else if (
        code === "COMPUTER_ACCESS_DENIED" ||
        code === "COMPUTER_ACCESSIBILITY_REQUIRED"
      )
        this.stop = "access";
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
  }
  restrict(tools: Entry[]) {
    const previous = this.latest;
    let snapshot: string | undefined,
      frontmost: boolean | undefined,
      elements: Array<Record<string, unknown> & { ref: number }> = [];
    if (previous)
      try {
        const row = JSON.parse(previous.output);
        if (typeof row.snapshot === "string") {
          snapshot = row.snapshot;
          frontmost = row.frontmost;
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
      const schema = computerTools[name].parameters.properties;
      if (!("snapshot" in schema)) return [entry];
      if (!snapshot || (frontmost === false && name !== "computer_read"))
        return [];
      const matching =
        "ref" in schema
          ? elements
              .filter((e) => validWindowElement(name, e))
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
      const scoped = {
        ...def,
        parameters: {
          ...def.parameters,
          properties: {
            ...properties,
            snapshot: { type: "string", enum: [snapshot] },
            ...(matching ? { ref: { type: "integer", enum: matching } } : {}),
          },
        },
      };
      return [entry.function ? { ...entry, function: scoped } : scoped];
    });
  }
  notice(ru: boolean) {
    switch (this.stop) {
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
      case "access":
        return ru
          ? "Не удаётся подключиться к окну. Проверьте универсальный доступ для Runóza и напишите «Продолжи», чтобы заново подключить приложение."
          : "Window access is unavailable. Check Accessibility for Runóza and say “Continue” to reconnect.";
    }
  }
}
