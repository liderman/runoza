import { isComputerTool, validComputerInput } from "@runoza/contracts";
import { injectionSignal } from "./risk.ts";

// UI labels come from the selected application, never from tool arguments.
// Even a matching reference remains single-use and is checked again by the Mac.
const navigation =
  /^(?:settings|preferences|general|appearance|models?|model settings|providers?|model providers?|extensions|search|filter|back|next tab|sidebar|show sidebar|expand|collapse|details|help|about|настройки(?: моделей)?|общие|внешний вид|модели|провайдеры|расширения|поиск|фильтр|назад|развернуть|свернуть|подробнее|справка|о программе)$/iu;
const sensitive =
  /(?:delet|remov|trash|eras|clear|discard|reset|overwrite|replac|uninstall|instal|execut|\brun\b|terminal|shell|command|send|submit|post\b|publish|upload|share\b|deploy|push\b|merge|purchas|checkout|order|buy|pay|billing|transfer|sign.in|log.in|log.out|passw|token|secret|credential|api.?key|security|access|permission|trust|grant|allow|authoriz|confirm|accept|save|connect|enable|disable|удал|очист|сброс|замен|установ|запуск|запуст|выполн|команд|терминал|отправ|публик|загруз|подел|оплат|купить|заказ|перевод|парол|секрет|ключ|токен|войти|выход|доступ|разреш|довер|подтверд|принять|сохран|подключ|безопас|отключ|включ)/iu;
type Target = { app: string; role: string; label: string; sortable: boolean };
type Assessment = { routine: true } | { routine: false; target: Target };
export function assessComputer(
  tool: string,
  input: string,
  output?: string | null,
): Assessment | undefined {
  try {
    const args = JSON.parse(input);
    if (!isComputerTool(tool) || !validComputerInput(tool, args)) return;
    if (tool === "computer_focus") return { routine: true };
    if (!output) return;
    const obs = JSON.parse(output);
    if (
      !args.snapshot ||
      obs.snapshot !== args.snapshot ||
      injectionSignal(output)
    )
      return;
    if (
      tool === "computer_wheel" ||
      (tool === "computer_pointer" && args.action === "move")
    )
      return obs.width && obs.height ? { routine: true } : undefined;
    if (!Array.isArray(obs.elements)) return;
    const matches = obs.elements.filter(
      (e: { ref: number; focused?: boolean }) =>
        args.ref ? e.ref === args.ref : e.focused === true,
    );
    if (matches.length !== 1) return;
    const row = matches[0];
    if (row.disabled || typeof row.role !== "string") return;
    if (tool === "computer_scroll" && row.scroll) return { routine: true };
    if (tool === "computer_focus_element" && row.focusable)
      return { routine: true };
    if (
      tool === "computer_action" &&
      args.action === "AXShowMenu" &&
      row.actions?.includes(args.action)
    )
      return { routine: true };
    const label = [row.title, row.label, row.placeholder]
      .filter(Boolean)
      .join(" ")
      .trim()
      .normalize("NFKC");
    const app = String(obs.window ?? "")
      .split(" — ")[0]!
      .slice(0, 100);
    if (
      !app ||
      sensitive.test(app) ||
      sensitive.test(label) ||
      /[\p{Cc}\p{Cf}]/u.test(label) ||
      label.length > 160
    )
      return;
    if (
      ["computer_key", "computer_press"].includes(tool) &&
      row.focused &&
      !row.sortable &&
      ["Tab", "Shift+Tab", "PageUp", "PageDown", "Meta+f"].includes(args.key)
    )
      return { routine: true };
    if (!label) return;
    const target = {
      app,
      role: row.role,
      label,
      sortable: row.sortable === true,
    };
    if (tool === "computer_click" && row.click) {
      if (
        ["AXButton", "AXTab", "AXRadioButton", "AXDisclosureTriangle"].includes(
          row.role,
        ) &&
        navigation.test(label)
      )
        return { routine: true };
      if (
        [
          "AXButton",
          "AXTab",
          "AXRadioButton",
          "AXCheckBox",
          "AXDisclosureTriangle",
          "AXMenuItem",
          "AXPopUpButton",
          "AXTextField",
          "AXComboBox",
        ].includes(row.role)
      )
        return { routine: false, target };
    }
    if (
      ((tool === "computer_fill" && row.fill) ||
        (tool === "computer_type" && row.focused)) &&
      ["AXTextField", "AXComboBox", "AXTextArea"].includes(row.role) &&
      args.text.length <= 160 &&
      !/[\p{Cc}\p{Cf}]/u.test(args.text) &&
      !sensitive.test(args.text) &&
      !/(?:[A-Za-z0-9_-]{24,}|@|:\/\/)/u.test(args.text) &&
      !injectionSignal(args.text)
    )
      return { routine: false, target };
  } catch {
    // Missing or malformed evidence always requires the user.
  }
  return;
}
