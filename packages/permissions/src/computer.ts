import { isComputerTool, validComputerInput } from "@runoza/contracts";
import { injectionSignal } from "./risk.ts";

// UI labels come from the selected application, never from tool arguments.
// Even a matching reference remains single-use and is checked again by the Mac.
const navigation =
  /^(?:settings|preferences|general|appearance|models?|model settings|providers?|model providers?|extensions|search|filter|back|next tab|sidebar|show sidebar|expand|collapse|details|help|about|настройки(?: моделей)?|общие|внешний вид|модели|провайдеры|расширения|поиск|фильтр|назад|развернуть|свернуть|подробнее|справка|о программе)$/iu;
const sensitive =
  /(?:delet|remov|trash|eras|clear|discard|reset|overwrite|replac|uninstall|instal|execut|(?<![\p{L}\p{M}\p{N}_])run(?![\p{L}\p{M}\p{N}_])|terminal|shell|command|send|submit|post\b|publish|upload|share\b|deploy|push\b|merge|purchas|checkout|order|buy|pay|billing|transfer|sign.in|log.in|log.out|passw|token|secret|credential|api.?key|security|access|permission|trust|grant|allow|authoriz|confirm|accept|save|connect|enable|disable|удал|очист|сброс|замен|установ|запуск|запуст|выполн|команд|терминал|отправ|публик|загруз|подел|оплат|купить|заказ|перевод|парол|секрет|ключ|токен|войти|выход|доступ|разреш|довер|подтверд|принять|сохран|подключ|безопас|отключ|включ)/iu;
type Target = {
  app: string;
  role: string;
  label: string;
  sortable: boolean;
  numericChange?: number;
  chat?: {
    operation: "newChat" | "enterPrompt" | "submitPrompt";
    modelControl: string;
    prompt?: string;
    windowScope: string;
  };
};
type Assessment =
  | { routine: true; navigation?: string }
  | { routine: false; target: Target };
export type ComputerStep = {
  tool: string;
  input: string;
  output: string | null;
};
type Control = {
  ref: number;
  role: string;
  label?: string;
  title?: string;
  placeholder?: string;
  focused?: boolean;
  click?: boolean;
  disabled?: boolean;
  fill?: boolean;
  hidden?: boolean;
  sortable?: boolean;
  hintOnly?: boolean;
  moreText?: boolean;
  value?: string;
  parent?: number;
};

const newChat =
  /^(?:new (?:chat|task|conversation)|нов(?:ый чат|ая (?:задача|беседа)))$/iu;
const submit =
  /^(?:send(?: message| prompt)?|отправить(?: сообщение| запрос)?)$/iu;
const editor =
  /^(?:ask |message |send a message|type a message|введите (?:сообщение|запрос)|спросите )/iu;
function usable(row: Control) {
  return !row.hidden && !row.disabled && !row.hintOnly && !row.sortable;
}
function safeText(text: string) {
  return (
    text.length <= 160 &&
    !/[\p{Cc}\p{Cf}]/u.test(text) &&
    !sensitive.test(text) &&
    !/(?:[A-Za-z0-9_-]{24,}|@|:\/\/)/u.test(text) &&
    !injectionSignal(text)
  );
}

// An action receipt can contain just the changed rows. Older observations
// may identify a model picker, never supply the current target or draft.
function chatTarget(
  tool: string,
  args: { ref?: number; text?: string; key?: string },
  app: string,
  scope: string,
  rows: Control[],
  steps: ComputerStep[],
  request: string,
): Assessment | undefined {
  const button = rows.find((r) => r.ref === args.ref);
  const title = (r: Control) =>
    [r.title, r.label].filter(Boolean).join(" ").trim();
  const buttons = rows.filter(
    (r) => usable(r) && r.click && r.role === "AXButton",
  );
  const create = buttons.filter((r) => newChat.test(title(r)));
  const opening =
    create.length === 1 &&
    ((tool === "computer_key" && args.key === "Meta+n") ||
      (tool === "computer_click" && button === create[0]));
  const typing = tool === "computer_fill" || tool === "computer_type";
  const enter =
    (tool === "computer_press" || tool === "computer_key") &&
    args.key === "Enter";
  if (
    !opening &&
    !typing &&
    !enter &&
    !(tool === "computer_click" && button && submit.test(title(button)))
  )
    return;
  if (!request.toLowerCase().includes(app.toLowerCase())) return;
  let modelControl: string | undefined;
  let lastEdit: ComputerStep | undefined;
  for (const step of steps) {
    if (!step.output || injectionSignal(step.output)) break;
    const state = JSON.parse(step.output);
    if (
      state.windowScope !== scope ||
      state.window?.split(" — ")[0] !== app ||
      state.modal
    )
      break;
    if (
      !lastEdit &&
      !["computer_snapshot", "computer_find", "computer_wait"].includes(
        step.tool,
      )
    )
      lastEdit = step;
    if (!Array.isArray(state.elements)) break;
    if (modelControl && lastEdit) break;
    if (modelControl) continue;
    const controls = state.elements as Control[];
    const pickers = controls.filter(
      (r) =>
        usable(r) &&
        r.role === "AXPopUpButton" &&
        r.click &&
        r.parent &&
        /^(?:choose model|выбрать модель|[\w.-]+\/[\w.:-]+(?: on)?)$/iu.test(
          title(r),
        ) &&
        !sensitive.test(title(r)),
    );
    if (pickers.length > 1) return;
    if (pickers.length === 1) {
      const picker = pickers[0]!;
      if (
        !controls.some(
          (r) =>
            r.role === "AXTextArea" &&
            r.fill &&
            usable(r) &&
            r.parent === picker.parent &&
            editor.test(r.placeholder ?? ""),
        )
      ) {
        if (state.partial === true) continue;
        return;
      }
      modelControl = title(picker);
    }
  }
  if (!modelControl) return;
  if (opening)
    return {
      routine: false,
      target: {
        app,
        role: "AXButton",
        label: title(create[0]!),
        sortable: false,
        chat: { operation: "newChat", modelControl, windowScope: scope },
      },
    };
  const fields = rows.filter((r) => r.role === "AXTextArea" && r.focused);
  const field = fields[0];
  if (
    !field ||
    fields.length !== 1 ||
    !usable(field) ||
    !field.fill ||
    field.moreText ||
    !field.parent ||
    sensitive.test(title(field)) ||
    !editor.test(field.placeholder ?? "") ||
    sensitive.test(
      field.placeholder?.replace(/, \/ for commands or capabilities$/iu, "") ??
        "",
    )
  )
    return;
  const draft = (field.value ?? "").replace(/\n$/u, "");
  const prompt = typing ? args.text : draft;
  if (
    !prompt ||
    !safeText(prompt) ||
    !request.includes(prompt) ||
    !/^[\p{L}\p{N} .,!?+×=():%-]+$/u.test(prompt) ||
    /(?:\d{7}|\b(?:sudo|bash|curl|ssh|eval|python|powershell)\b)/iu.test(prompt)
  )
    return;
  if (typing) {
    if (draft || (args.ref && field.ref !== args.ref)) return;
  } else {
    if (
      !lastEdit ||
      !["computer_fill", "computer_type"].includes(lastEdit.tool) ||
      JSON.parse(lastEdit.input).text !== prompt ||
      !["valueVerified", "changed"].includes(
        JSON.parse(lastEdit.output!).effect,
      )
    )
      return;
    const receipt = JSON.parse(lastEdit.output!);
    if (
      !receipt.elements.some(
        (r: Control) =>
          r.role === "AXTextArea" &&
          r.focused &&
          r.fill &&
          usable(r) &&
          !r.moreText &&
          r.value?.replace(/\n$/u, "") === prompt &&
          r.placeholder === field.placeholder,
      )
    )
      return;
    const send = buttons.filter(
      (r) => r.parent === field.parent && submit.test(title(r)),
    );
    if (
      send.length !== 1 ||
      (enter ? args.ref && args.ref !== field.ref : button !== send[0])
    )
      return;
  }
  const action = typing || enter ? field : button!;
  return {
    routine: false,
    target: {
      app,
      role: action.role,
      label: title(action) || field.placeholder!,
      sortable: false,
      chat: {
        operation: typing ? "enterPrompt" : "submitPrompt",
        modelControl,
        prompt,
        windowScope: scope,
      },
    },
  };
}

export function assessComputer(
  tool: string,
  input: string,
  output?: string | null,
  context?: { steps: ComputerStep[]; request: string },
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
      /[\p{Cc}\p{Cf}]/u.test(label) ||
      label.length > 160
    )
      return;
    if (
      context &&
      scoped &&
      obs.frontmost === true &&
      !obs.menuOpen &&
      !row.sortable &&
      obs.focus?.role === "AXTextArea" &&
      !obs.focus.disabled &&
      !sensitive.test([obs.focus.title, obs.focus.label].join(" "))
    ) {
      const resolved = chatTarget(
        tool,
        args,
        app,
        scoped,
        rows,
        context.steps,
        context.request,
      );
      if (resolved) return resolved;
    }
    if (sensitive.test(label)) return;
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
        context &&
        scoped &&
        args.key === "Space" &&
        row.role === "AXPopUpButton" &&
        obs.frontmost === true &&
        !obs.menuOpen &&
        label &&
        !row.expanded &&
        rows.filter((item: Control) => item.focused).length === 1 &&
        rows.some(
          (item: Control) =>
            item.focused &&
            item.role === row.role &&
            item.click &&
            usable(item) &&
            [item.title, item.label].filter(Boolean).join(" ").trim() === label,
        )
      )
        return nav;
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
      safeText(args.text)
    ) {
      // Supply evidence for relative edits without sending the observation
      // or unrelated field values. This is never sufficient for approval.
      if (
        context &&
        scoped &&
        tool === "computer_fill" &&
        row.role === "AXTextField" &&
        !row.moreText &&
        typeof row.value === "string" &&
        /^(?:0|[1-9]\d{0,5})$/.test(row.value) &&
        /^(?:0|[1-9]\d{0,5})$/.test(args.text) &&
        context.request.toLowerCase().includes(label.toLowerCase())
      ) {
        const numericChange = Number(args.text) - Number(row.value);
        if (
          numericChange &&
          context.request
            .match(/\d+/g)
            ?.includes(String(Math.abs(numericChange)))
        ) {
          return { routine: false, target: { ...target, numericChange } };
        }
      }
      return { routine: false, target };
    }
  } catch {
    // Missing or malformed evidence always requires the user.
  }
  return;
}
