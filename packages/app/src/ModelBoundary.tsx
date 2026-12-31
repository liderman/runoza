import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate, translatedLabels } from "@runoza/ui/language";
import { Disclosure, Flex, Text } from "@gravity-ui/uikit";
import type { ChatRun } from "@runoza/contracts";
import { chatText } from "./chat-locales.ts";

export function ModelBoundary({
  run,
  locale,
}: {
  run: ChatRun;
  locale: Language;
}) {
  const state = run.model_journal_state;
  if (!state || state === "unavailable") return null;
  const ru = locale === "ru";
  const labels: Record<string, string> = ru
    ? {
        recording: ruCopy.ModelBoundary.recording,
        committed: ruCopy.ModelBoundary.committed,
        final: ruCopy.ModelBoundary.final,
        resuming: ruCopy.ModelBoundary.resuming,
        restored: ruCopy.ModelBoundary.restored,
        blocked: ruCopy.ModelBoundary.blocked,
      }
    : translatedLabels(locale, {
        recording: "Round not yet confirmed",
        committed: "Round results saved",
        final: "Response saved",
        resuming: "Recovery queued",
        restored: "Resumed from saved boundary",
        blocked: "Automatic recovery stopped",
      });
  return (
    <Disclosure
      summary={
        translate(locale, "Recovery boundary") + ` · ${run.model_round ?? 0}`
      }
    >
      <Flex direction="column" gap="spacing-2" paddingBlock="spacing-2">
        <Text
          color={state === "blocked" ? "warning" : "secondary"}
          className="agent-wrap"
        >
          {labels[state] ?? labels.recording}
        </Text>
        <Text variant="caption-2">
          {translate(locale, "Round recoveries: ")}
          {run.model_recovery_count ?? 0}/2
        </Text>
        {run.model_journal_reason && (
          <Text className="agent-wrap">
            {chatText(locale)(run.model_journal_reason)}
          </Text>
        )}
        <Text variant="caption-2" color="secondary">
          {translate(
            locale,
            "Saved results are reused without replaying actions. An incomplete result batch needs review before a new request.",
          )}
        </Text>
      </Flex>
    </Disclosure>
  );
}
