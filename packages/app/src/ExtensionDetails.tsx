import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Flex, Label, Text } from "@gravity-ui/uikit";
import type { ExtensionEntry } from "./SkillCommands.tsx";

export function extensionExample(item: ExtensionEntry, locale: Language) {
  return item.kind === "skill"
    ? locale === "ru"
      ? `Примени навык «${item.name}» к моей задаче: опиши подход и необходимые проверки.`
      : translate(
          locale,
          "Apply the “{0}” skill to my task: explain the approach and the checks needed.",
          item.name,
        )
    : locale === "ru"
      ? `Найди через «${item.name}» информацию по моей задаче и укажи источники.`
      : translate(
          locale,
          "Find information for my task through “{0}” and cite the sources.",
          item.name,
        );
}
export function extensionUnavailable(
  item: ExtensionEntry,
  workspace?: boolean,
) {
  return (
    !item.enabled ||
    !item.available ||
    (workspace === false && item.transport === "stdio")
  );
}
export function extensionReason(
  item: ExtensionEntry,
  locale: Language,
  workspace?: boolean,
) {
  const ru = locale === "ru";
  switch (item.reason) {
    case "manual_in_chat":
      return ru
        ? "Скилл требует ручного вызова в беседе."
        : translate(locale, "This skill requires manual invocation in a chat.");
    case "disabled_by_administrator":
      return item.kind === "mcp"
        ? ru
          ? "Проверьте, включены ли подключение и функция MCP. Для stdio также нужен «Код». Учитываются запреты организации."
          : translate(
              locale,
              "Check the connection and the MCP feature are enabled. Stdio also requires Code. Organization restrictions apply.",
            )
        : ru
          ? "Запрещено администратором"
          : translate(locale, "Disabled by administrator");
    case "device_workspace_required":
      return ru
        ? "Нужна рабочая область на подключённом устройстве"
        : translate(locale, "Workspace on the connected device required");
    case "device_offline":
      return ru ? "Устройство отключено" : translate(locale, "Device offline");
    case "version_unavailable":
      return ru
        ? "Версия навыка недоступна"
        : translate(locale, "Skill version unavailable");
  }
  if (!item.enabled)
    return ru ? "Не включено" : translate(locale, "Not enabled");
  if (!item.available)
    return ru
      ? "Недоступно в этом контексте"
      : translate(locale, "Unavailable in this context");
  if (workspace === false && item.transport === "stdio")
    return ru
      ? "Нужна рабочая область"
      : translate(locale, "Workspace required");
  return null;
}
/** Availability is distinct from authentication and permission to execute tools. */
export function ExtensionDetails({
  item,
  locale,
  workspace,
}: {
  item: ExtensionEntry;
  locale: Language;
  workspace?: boolean;
}) {
  const ru = locale === "ru",
    unavailable = extensionUnavailable(item, workspace);
  return (
    <Flex direction="column" gap="spacing-2">
      <Flex gap="spacing-2" wrap="wrap">
        <Label size="s">
          {item.kind === "skill"
            ? ru
              ? item.enabled
                ? "Установлено"
                : "В каталоге"
              : item.enabled
                ? translate(locale, "Installed")
                : translate(locale, "In catalog")
            : ru
              ? "Подключение настроено"
              : translate(locale, "Connection configured")}
        </Label>
        <Label size="s" theme={item.enabled ? "success" : "unknown"}>
          {item.enabled
            ? ru
              ? "Включено"
              : translate(locale, "Enabled")
            : ru
              ? "Выключено"
              : translate(locale, "Disabled")}
        </Label>
        <Label size="s" theme={unavailable ? "unknown" : "info"}>
          {unavailable
            ? ru
              ? "Недоступно"
              : translate(locale, "Unavailable")
            : ru
              ? "Доступно в этом контексте"
              : translate(locale, "Available in this context")}
        </Label>
      </Flex>
      {extensionReason(item, locale, workspace) && (
        <Text variant="caption-2" color="secondary">
          {extensionReason(item, locale, workspace)}
        </Text>
      )}
      {item.kind === "skill" && item.manifest?.userInvocable === false && (
        <Text variant="caption-2" color="secondary">
          {ru
            ? "В этой версии отключён ручной вызов через / и «Попробовать»."
            : translate(
                locale,
                "This version disables manual invocation with / and Try.",
              )}
        </Text>
      )}
      {item.kind === "mcp" && (
        <Text variant="caption-2" color="secondary">
          {ru
            ? "Авторизация проверяется при подключении. Выполнение инструментов подчиняется текущим разрешениям."
            : translate(
                locale,
                "Authorization is checked when connecting. Tool execution follows current permissions.",
              )}
        </Text>
      )}
      <Text variant="caption-2" color="secondary">
        {ru
          ? "Пример — уточните задачу перед отправкой:"
          : translate(locale, "Example — specify your task before sending:")}
      </Text>
      <Text>{extensionExample(item, locale)}</Text>
    </Flex>
  );
}
