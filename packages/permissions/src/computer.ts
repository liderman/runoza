import { isComputerTool, validComputerInput } from "@runoza/contracts";
import { injectionSignal } from "./risk.ts";

// UI labels come from the selected application, never from tool arguments.
// Even a matching reference remains single-use and is checked again by the Mac.
const navigation =
  /^(?:settings|preferences|general|appearance|models?|model settings|providers?|model providers?|extensions|search|filter|back|next tab|sidebar|show sidebar|expand|collapse|details|help|about|настройки(?: моделей)?|общие|внешний вид|модели|провайдеры|расширения|поиск|фильтр|назад|развернуть|свернуть|подробнее|справка|о программе)$/iu;
const sensitive =
  /(?:delet|remov|trash|eras|clear|discard|reset|overwrite|replac|uninstall|instal|execut|\brun\b|terminal|shell|command|send|submit|post\b|publish|upload|share\b|deploy|push\b|merge|purchas|checkout|order|buy|pay|billing|transfer|sign.in|log.in|log.out|passw|token|secret|credential|api.?key|security|access|permission|trust|grant|allow|authoriz|confirm|accept|save|connect|enable|disable|удал|очист|сброс|замен|установ|запуск|запуст|выполн|команд|терминал|отправ|публик|загруз|подел|оплат|купить|заказ|перевод|парол|секрет|ключ|токен|войти|выход|доступ|разреш|довер|подтверд|принять|сохран|подключ|безопас|отключ|включ)/iu;
type Target = { app: string; role: string; label: string; sortable: boolean };
type Assessment =
  | { routine: true; navigation?: string }
  | { routine: false; target: Target };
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
    if (
      obs.frontmost === false ||
      obs.modal ||
      obs.elements?.some?.((e: { modal?: boolean }) => e.modal)
    )
      return;
    const scoped =
      typeof obs.windowScope === "string" &&
      /^[a-f0-9-]{36}$/.test(obs.windowScope)
        ? obs.windowScope
        : undefined;
    const nav: Assessment = {
      routine: true,
      ...(scoped ? { navigation: scoped } : {}),
    };
    const pointer = tool === "computer_pointer";
    const rows = Array.isArray(obs.elements) ? obs.elements : [];
    const matches = pointer
      ? scoped && args.action === "click" && Array.isArray(obs.targets)
        ? obs.targets.filter(
            (t: Record<string, number>) =>
              args.x >= t.x0! &&
              args.x < t.x1! &&
              args.y >= t.y0! &&
              args.y < t.y1!,
          )
        : []
      : args.ref
        ? rows.filter((e: { ref: number }) => e.ref === args.ref)
        : obs.focus
          ? [{ ...obs.focus, focused: true }]
          : rows.filter((e: { focused?: boolean }) => e.focused === true);
    if (matches.length !== 1) return;
    const row = matches[0];
    if (
      row.disabled ||
      row.hidden ||
      row.hintOnly ||
      typeof row.role !== "string"
    )
      return;
    if (tool === "computer_scroll" && row.scroll) return { routine: true };
    if (tool === "computer_focus_element" && row.focusable)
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
      tool === "computer_action" &&
      args.action === "AXShowMenu" &&
      row.actions?.includes(args.action) &&
      label
    )
      return nav;
    if (
      ["computer_key", "computer_press"].includes(tool) &&
      row.focused &&
      !row.sortable
    ) {
      if (
        ["Tab", "Shift+Tab", "PageUp", "PageDown", "Meta+f"].includes(
          args.key,
        ) &&
        [
          "AXButton",
          "AXTab",
          "AXCheckBox",
          "AXRadioButton",
          "AXMenuItem",
          "AXPopUpButton",
          "AXList",
          "AXComboBox",
          "AXTextField",
          "AXDisclosureTriangle",
          "AXScrollArea",
        ].includes(row.role)
      )
        return nav;
      if (
        args.key === "Escape" &&
        scoped &&
        obs.effect === "menuOpened" &&
        obs.targetRole === "AXPopUpButton" &&
        row.role === "AXGroup" &&
        row.subrole === "AXApplicationDialog" &&
        rows.some((item: { role?: string }) => item.role === "AXList") &&
        rows.some(
          (item: { subrole?: string }) => item.subrole === "AXSearchField",
        ) &&
        !rows.some(
          (item: { role?: string; label?: string; title?: string }) =>
            item.role === "AXTextArea" ||
            sensitive.test([item.title, item.label].join(" ")),
        )
      )
        return nav;
      if (
        args.key === "Escape" &&
        scoped &&
        obs.menuOpen === true &&
        [
          "AXMenu",
          "AXMenuItem",
          "AXList",
          "AXPopUpButton",
          "AXComboBox",
          "AXTextField",
        ].includes(row.role)
      )
        return nav;
    }
    if (!label) return;
    const target = {
      app,
      role: row.role,
      label,
      sortable: row.sortable === true,
    };
    if ((tool === "computer_click" || pointer) && row.click) {
      if (
        scoped &&
        (["AXTab", "AXDisclosureTriangle", "AXPopUpButton"].includes(
          row.role,
        ) ||
          (row.role === "AXButton" &&
            (navigation.test(label) ||
              /^(back to workspace|к рабочей области|choose model|выбрать модель)$/iu.test(
                label,
              ))))
      )
        return nav;
      if (pointer) return;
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
