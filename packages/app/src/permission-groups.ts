import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import type { GroupPermission } from "@runoza/contracts";
export function groupLabel(group: GroupPermission, locale: Language) {
  if (group.kind === "mcp") return "MCP · " + group.method;
  if (group.kind === "browse")
    return (
      (group.controls
        ? translate(locale, "Read and interact")
        : translate(locale, "Open and read")) +
      " · " +
      group.origin
    );
  if (group.kind === "site")
    return translate(locale, "Open pages on ") + group.origin;
  if (group.kind === "inspect")
    return translate(locale, "Commands") + " pwd, ls, wc, cat, head, tail";
  if (group.access === "read") return translate(locale, "Read files");
  return translate(locale, "Read and edit files");
}
export function groupHelp(
  group: GroupPermission,
  locale: Language,
  workspace: boolean,
) {
  const scope =
    locale === "ru"
      ? workspace
        ? ruCopy["permission-groups"]["folder"]
        : ruCopy["permission-groups"]["chat"]
      : workspace
        ? translate(locale, "All chats in this folder")
        : translate(locale, "This chat");
  return scope + ". " + groupDetails(group, locale);
}
function groupDetails(group: GroupPermission, locale: Language) {
  if (group.kind === "mcp")
    return translate(
      locale,
      "Same method and parameters on this connection. Page, offset and limit may vary up to 500. Configuration changes require new approval.",
    );
  if (group.kind === "browse")
    return (
      groupLabel(group, locale) +
      translate(
        locale,
        ". Includes waiting and scrolling. Data entry and form submission need separate review.",
      )
    );
  if (group.kind === "site")
    return translate(
      locale,
      "Open pages on {0}, including new tabs. Clicks, typing, other subdomains and payment or deletion URLs require separate review.",
      group.origin,
    );
  if (group.kind === "inspect")
    return translate(
      locale,
      "Use pwd, ls, wc, cat, head, tail with different arguments, without chaining or redirects. Commands can follow symbolic links.",
    );
  return translate(
    locale,
    "Applies throughout the workspace and subfolders. Hidden paths, keys, agent settings, commands and attachments are reviewed separately.",
  );
}
