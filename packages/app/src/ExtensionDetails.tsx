import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Flex, Label, Text } from "@gravity-ui/uikit";
import type { ExtensionEntry } from "./SkillCommands.tsx";

export function extensionExample(item: ExtensionEntry, locale: Language) {
  return item.kind === "skill"
    ? translate(
        locale,
        "Apply the “{0}” skill to my task: explain the approach and the checks needed.",
        item.name,
      )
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
  switch (item.reason) {
    case "manual_in_chat":
      return translate(
        locale,
        "This skill requires manual invocation in a chat.",
      );
    case "disabled_by_administrator":
      return item.kind === "mcp"
        ? translate(
            locale,
            "Check the connection and the MCP feature are enabled. Stdio also requires Code. Organization restrictions apply.",
          )
        : translate(locale, "Disabled by administrator");
    case "device_workspace_required":
      return translate(locale, "Workspace on the connected device required");
    case "device_offline":
      return translate(locale, "Device offline");
    case "version_unavailable":
      return translate(locale, "Skill version unavailable");
  }
  if (!item.enabled) return translate(locale, "Not enabled");
  if (!item.available) return translate(locale, "Unavailable in this context");
  if (workspace === false && item.transport === "stdio")
    return translate(locale, "Workspace required");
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
                ? ruCopy.ExtensionDetails.installed
                : ruCopy.ExtensionDetails.catalog
              : item.enabled
                ? translate(locale, "Installed")
                : translate(locale, "In catalog")
            : translate(locale, "Connection configured")}
        </Label>
        <Label size="s" theme={item.enabled ? "success" : "unknown"}>
          {item.enabled
            ? translate(locale, "Enabled")
            : translate(locale, "Disabled")}
        </Label>
        <Label size="s" theme={unavailable ? "unknown" : "info"}>
          {unavailable
            ? ru
              ? ruCopy.ExtensionDetails.Unavailable
              : translate(locale, "Unavailable")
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
          {translate(
            locale,
            "This version disables manual invocation with / and Try.",
          )}
        </Text>
      )}
      {item.kind === "mcp" && (
        <Text variant="caption-2" color="secondary">
          {translate(
            locale,
            "Authorization is checked when connecting. Tool execution follows current permissions.",
          )}
        </Text>
      )}
      <Text variant="caption-2" color="secondary">
        {translate(locale, "Example — specify your task before sending:")}
      </Text>
      <Text>{extensionExample(item, locale)}</Text>
    </Flex>
  );
}
