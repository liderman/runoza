import { readFile } from "node:fs/promises";
import { requestsLiveBrowser, requestsLiveComputer } from "./prompt.ts";

export const COMPUTER_SKILL_ID = "builtin:runoza-computer";
export function computerSkillText() {
  return readFile(
    new URL("./skills/computer/SKILL.md", import.meta.url),
    "utf8",
  );
}
type Access = { grant: string; control: boolean; visual?: boolean };

// A prepared desktop transport is not evidence that the user wants a web tab.
// A URL alone (e.g. a provider endpoint in Settings) must not enable the browser.
export function deviceScope(text: string, connected: boolean, shared?: Access) {
  const computer = connected ? shared : undefined;
  const excludeWeb =
    /(?:не (?:открывай|используй|через|в) (?:встроенн\p{L}* )?браузер|без браузера|(?:do not use|without) (?:the )?browser)/iu.test(
      text,
    );
  const explicitWeb =
    !excludeWeb &&
    (requestsLiveBrowser(text) ||
      /\b(?:browser|website|web page|browser_use)\b|(?:в браузере|через браузер|на сайте|открой сайт|веб-страниц|встроенн\p{L}* браузер)|builtin:runoza-browser/iu.test(
        text,
      ));
  const nativeRequest =
    requestsLiveComputer(text) || text.includes(COMPUTER_SKILL_ID);
  const browser = connected && (!computer || explicitWeb);
  const nativeOnly = !!computer && !browser;
  const workspace =
    /\b(?:shell|terminal|codebase|repository|workspace|script|source code)\b|(?:репозитори|терминал|исходник|напиши код|скрипт|выполни команд|проекте|рабочей папке)/iu.test(
      text,
    );
  return {
    computer,
    browser,
    nativeOnly,
    windowTask: nativeOnly && nativeRequest && !workspace,
  };
}

export async function deviceInstructions(
  scope: ReturnType<typeof deviceScope>,
) {
  const access = scope.computer;
  if (!access) return "";
  const mode = access.control
    ? "Control enabled. Use only currently available operations."
    : "VIEW ONLY. No clicks, typing, launches or changes. For changes tell the user to click the shared window indicator to stop, click the monitor again, choose the app, enable «Управление» (Control), click «Поделиться» (Share), then resend. Never attempt a workaround.";
  const visual = access.visual
    ? "Visual access enabled."
    : "No automatic images. Prefer Accessibility. Saving a screenshot requires confirmation.";
  return (
    "\n## Mac window access\n" +
    mode +
    " " +
    visual +
    "\n" +
    (scope.nativeOnly
      ? await computerSkillText()
      : "For native controls load skills_read with versionId " +
        COMPUTER_SKILL_ID +
        ". Use computer_* for apps, browser_* for embedded web pages. Never transfer references between them.")
  );
}

// A model can claim a successful edit even when it received no input tools.
// Handle explicit commands locally. Keep diagnostic questions and negated
// commands available for inspection in read-only sessions.
export function controlNotice(
  scope: ReturnType<typeof deviceScope>,
  text: string,
) {
  if (!scope.windowTask || !scope.computer || scope.computer.control) return;
  const request = text.replace(
    /(?:^|\s)(?:не|don't|do not|never)\s+\p{L}+/giu,
    " ",
  );
  if (
    /(?:^|\s)(?:как|объясни|подскажи|инструкция|how|explain)(?=\s)/iu.test(
      request,
    )
  )
    return;
  const edit =
    /(?:^|[^\p{L}])(?:настрой|подключи|добавь|заполни|открой|запусти|нажми|введи|выбери|включи|выключи|отключи|переключи|набери|напиши|прокрути|перетащи|замени|кликни|поставь|убери|измени|сохрани|configure|connect|set up|click|type|write|fill|press|open|launch|check the box|uncheck|select|enable|disable|turn on|turn off|drag|scroll|switch|toggle|replace|enter)(?!\p{L})/iu;
  if (!edit.test(request)) return;
  return /[а-яё]/iu.test(text)
    ? "Окно подключено в режиме «Просмотр». Ничего не изменено. Нажмите на индикатор окна в чате, чтобы отключить просмотр. Затем нажмите значок монитора, выберите окно, включите «Управление» и нажмите «Поделиться». Повторите запрос."
    : "The window is shared in View mode. Nothing was changed. Click the shared window indicator to stop sharing. Click the monitor, choose the window, enable Control and click Share. Then repeat your request.";
}
