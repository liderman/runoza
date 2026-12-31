import { createContext } from "react";
import type { IdentityClient } from "@runoza/api-client";
import type { Language } from "@runoza/ui/language";
import type {
  ChatMessage,
  ChatSnapshot,
  WidgetMeta,
  WidgetSelection,
  WidgetReference,
} from "@runoza/contracts";
import { Button, Flex, Icon, Text } from "@gravity-ui/uikit";
import { Xmark } from "@gravity-ui/icons";
import { translate } from "@runoza/ui/language";
export type DraftSelection = {
  input: WidgetSelection;
  label: string;
  version: number;
  family: string;
  live?: boolean;
};
export const WidgetContext = createContext<{
  api: IdentityClient;
  locale: Language;
  id: string;
  versions: WidgetMeta[];
  readOnly: boolean;
  attach?: (file: File) => void;
  add?: (item: DraftSelection, draft?: string) => void;
} | null>(null);
export {
  branchWidgets,
  finalText,
  referenceInputForWidget,
} from "./widget-messages.ts";
export function WidgetChips({
  entries,
  versions,
  remove,
  locale,
}: {
  entries: DraftSelection[];
  versions: WidgetMeta[];
  remove: (i: number) => void;
  locale: Language;
}) {
  return (
    <Flex wrap gap="spacing-1" className="widget-chips">
      {entries.map((item, i) => {
        const latest = versions.find((m) => m.family === item.family);
        return (
          <Flex
            key={i}
            alignItems="center"
            gap="spacing-1"
            className="widget-chip"
          >
            <div className="widget-chip-label" tabIndex={0}>
              <bdi>{item.label}</bdi> · v{item.version}
            </div>
            <Button
              size="s"
              aria-label={translate(locale, "Remove") + " · " + item.label}
              view="outlined"
              title={translate(locale, "Remove") + " · " + item.label}
              onClick={() => remove(i)}
            >
              <Icon data={Xmark} size={12} />
            </Button>
            {latest?.key !== item.input.key && (
              <Text color="warning">
                {latest
                  ? translate(locale, "Newer version") + " · v" + latest.version
                  : translate(locale, "Widget unavailable")}
              </Text>
            )}
          </Flex>
        );
      })}
    </Flex>
  );
}
