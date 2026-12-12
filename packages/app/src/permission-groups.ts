import type { GroupPermission } from "@runoza/contracts";
export function groupLabel(group: GroupPermission, locale: "ru" | "en") {
  const ru = locale === "ru";
  if (group.kind === "mcp") return "MCP · " + group.method;
  if (group.kind === "browse")
    return (
      (group.controls
        ? ru
          ? "Чтение и клики"
          : "Read and interact"
        : ru
          ? "Переходы и чтение"
          : "Open and read") +
      " · " +
      group.origin
    );
  if (group.kind === "site")
    return (ru ? "Переходы на " : "Open pages on ") + group.origin;
  if (group.kind === "inspect")
    return (ru ? "Команды" : "Commands") + " pwd, ls, wc, cat, head, tail";
  if (group.access === "read") return ru ? "Чтение файлов" : "Read files";
  return ru ? "Чтение и изменение файлов" : "Read and edit files";
}
export function groupHelp(
  group: GroupPermission,
  locale: "ru" | "en",
  workspace: boolean,
) {
  const scope =
    locale === "ru"
      ? workspace
        ? "Во всех чатах папки"
        : "В этом чате"
      : workspace
        ? "All chats in this folder"
        : "This chat";
  return scope + ". " + groupDetails(group, locale);
}
function groupDetails(group: GroupPermission, locale: "ru" | "en") {
  const ru = locale === "ru";
  if (group.kind === "mcp")
    return ru
      ? "Тот же метод и параметры на этом подключении. Допускается смена страницы, смещения и лимита до 500. Изменение конфигурации отменяет совпадение."
      : "Same method and parameters on this connection. Page, offset and limit may vary up to 500. Configuration changes require new approval.";
  if (group.kind === "browse")
    return (
      groupLabel(group, locale) +
      (ru
        ? ". Разрешены ожидание и прокрутка. Ввод данных и отправка форм проверяются отдельно."
        : ". Includes waiting and scrolling. Data entry and form submission need separate review.")
    );
  if (group.kind === "site")
    return ru
      ? `Переходы на ${group.origin}, включая новые вкладки. Для кликов, ввода, других поддоменов и адресов с признаками оплаты или удаления нужно отдельное решение.`
      : `Open pages on ${group.origin}, including new tabs. Clicks, typing, other subdomains and payment or deletion URLs require separate review.`;
  if (group.kind === "inspect")
    return ru
      ? "pwd, ls, wc, cat, head, tail с разными аргументами без цепочек и перенаправлений. Команды могут читать через символические ссылки."
      : "Use pwd, ls, wc, cat, head, tail with different arguments, without chaining or redirects. Commands can follow symbolic links.";
  return ru
    ? "На всю рабочую папку и подпапки. Скрытые пути, ключи, настройки агента, команды и прикрепление файлов проверяются отдельно."
    : "Applies throughout the workspace and subfolders. Hidden paths, keys, agent settings, commands and attachments are reviewed separately.";
}
