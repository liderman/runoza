import { messagePair } from "@runoza/ui/language";
import type { Language } from "@runoza/ui/language";
import { translate, localizedPair } from "@runoza/ui/language";
import { Text } from "@gravity-ui/uikit";
import { actionVerification, type CodeAction } from "@runoza/contracts";

export function ActionVerification({
  action,
  locale,
}: {
  action: CodeAction;
  locale: Language;
}) {
  const result = actionVerification(action);
  if (!result) return null;
  const labels = {
    passed: messagePair("Check passed"),
    failed: messagePair("Check failed"),
    not_run: messagePair("Check not run"),
    unknown: messagePair("Check result unknown"),
  };
  return (
    <Text
      as="div"
      variant="caption-2"
      color={
        result.outcome === "passed"
          ? "positive"
          : result.outcome === "failed"
            ? "danger"
            : "secondary"
      }
      className="run-verification"
    >
      {localizedPair(locale, labels[result.outcome])} · {result.label}
      {result.exitCode !== null
        ? ` · ${translate(locale, "exit")} ${result.exitCode}`
        : ""}
    </Text>
  );
}
