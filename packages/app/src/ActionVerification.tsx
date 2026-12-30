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
    passed: ["Проверка пройдена", "Check passed"],
    failed: ["Проверка не пройдена", "Check failed"],
    not_run: ["Проверка не выполнена", "Check not run"],
    unknown: ["Результат проверки неизвестен", "Check result unknown"],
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
        ? ` · ${locale === "ru" ? "код" : translate(locale, "exit")} ${result.exitCode}`
        : ""}
    </Text>
  );
}
