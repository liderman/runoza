import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { Paperclip, PlugConnection, Plus, Sparkles } from "@gravity-ui/icons";
import { Button, Icon, Menu } from "@gravity-ui/uikit";

export type ComposerAddition = "attachments" | "skill" | "mcp";

export function ComposerAddMenu({
  locale,
  disabled,
  attachmentCount,
  onChoose,
  onSearchProject,
}: {
  locale: Language;
  disabled: boolean;
  attachmentCount: number;
  onSearchProject?: () => void;
  onChoose: (item: ComposerAddition) => void;
}) {
  const label = translate(locale, "Add to message");
  const attachments =
    translate(locale, "Attachments") +
    (attachmentCount ? ` (${attachmentCount})` : "");
  return (
    <Menu
      aria-label={label}
      disabled={disabled}
      placement="top-start"
      trigger={
        <Button
          view="flat"
          disabled={disabled}
          title={label}
          aria-label={attachmentCount ? `${label} · ${attachments}` : label}
        >
          <Icon data={Plus} />
          {attachmentCount || null}
        </Button>
      }
    >
      <Menu.Item
        icon={<Icon data={Paperclip} />}
        onClick={() => onChoose("attachments")}
      >
        {attachments}
      </Menu.Item>
      {onSearchProject && (
        <Menu.Item onClick={onSearchProject}>
          {translate(locale, "Search project files")}
        </Menu.Item>
      )}
      <Menu.Item
        icon={<Icon data={Sparkles} />}
        onClick={() => onChoose("skill")}
      >
        {translate(locale, "Skills")}
      </Menu.Item>
      <Menu.Item
        icon={<Icon data={PlugConnection} />}
        onClick={() => onChoose("mcp")}
      >
        {translate(locale, "MCP connections")}
      </Menu.Item>
    </Menu>
  );
}
