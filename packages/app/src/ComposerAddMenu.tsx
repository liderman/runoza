import { memoryLabels } from "./memory-locales.ts";
import { useState } from "react";
import type { WidgetMode } from "@runoza/contracts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import {
  ChartMixed,
  Check,
  Paperclip,
  PlugConnection,
  Plus,
  Sparkles,
} from "@gravity-ui/icons";
import { Button, Icon, Menu, Text } from "@gravity-ui/uikit";

export type ComposerAddition = "attachments" | "skill" | "mcp";

export function ComposerAddMenu({
  locale,
  disabled,
  attachmentCount,
  onChoose,
  onSearchProject,
  widgetMode,
  onWidgetModeChange,
  memoryMode,
  onMemoryModeChange,
}: {
  locale: Language;
  disabled: boolean;
  attachmentCount: number;
  onSearchProject?: () => void;
  memoryMode?: "write" | "read" | "off";
  onMemoryModeChange?: (value: "write" | "read" | "off") => void;
  widgetMode: WidgetMode;
  onWidgetModeChange: (mode: WidgetMode) => void;
  onChoose: (item: ComposerAddition) => void;
}) {
  const mem = memoryLabels(locale);
  const label = translate(locale, "Add to message");
  const [compact, setCompact] = useState(false);
  const widgets = translate(locale, "Interactive answers");
  const modes: Record<WidgetMode, string> = {
    auto: translate(locale, "Automatic widgets"),
    requested: translate(locale, "Widgets on request"),
    text: translate(locale, "Text only"),
  };
  const choices = (["auto", "requested", "text"] as const).map((mode) => (
    <Menu.Item
      key={mode}
      selected={widgetMode === mode}
      icon={widgetMode === mode ? <Icon data={Check} /> : undefined}
      onClick={() => onWidgetModeChange(mode)}
    >
      {modes[mode]}
    </Menu.Item>
  ));
  const attachments =
    translate(locale, "Attachments") +
    (attachmentCount ? ` (${attachmentCount})` : "");
  return (
    <Menu
      aria-label={label}
      disabled={disabled}
      placement="top-start"
      onOpenChange={(open) => {
        if (open) setCompact(window.matchMedia("(max-width: 560px)").matches);
      }}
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
      <Menu.Divider />
      {memoryMode && (
        <Menu.Item>
          <span className="composer-mode-entry">
            {mem("memory")}
            <Text color="secondary" variant="caption-2">
              {mem(memoryMode)}
            </Text>
          </span>
          <Menu aria-label={mem("memory")}>
            {(["write", "read", "off"] as const).map((mode) => (
              <Menu.Item
                key={mode}
                selected={mode === memoryMode}
                onClick={() => onMemoryModeChange?.(mode)}
              >
                {mem(mode)}
              </Menu.Item>
            ))}
          </Menu>
        </Menu.Item>
      )}
      {compact ? (
        <div role="group" aria-label={widgets}>
          <div className="composer-widget-heading">
            <Icon data={ChartMixed} size={16} />
            {widgets}
          </div>
          {choices}
        </div>
      ) : (
        <Menu.Item icon={<Icon data={ChartMixed} />}>
          <span className="composer-mode-entry">
            <Text as="span">{widgets}</Text>
            <Text as="span" variant="caption-2" color="secondary">
              {modes[widgetMode]}
            </Text>
          </span>
          <Menu aria-label={widgets}>{choices}</Menu>
        </Menu.Item>
      )}
    </Menu>
  );
}
