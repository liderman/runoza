const reasons: Record<string, [string, string]> = {
  authorized_low_risk: [
    "Разрешённое действие с низким риском.",
    "Authorized low-risk action.",
  ],
  unclear_scope: [
    "Неясно, входит ли действие в ваше поручение.",
    "The action may exceed the requested scope.",
  ],
  external_effect: [
    "Действие затрагивает внешнюю систему.",
    "The action affects an external system.",
  ],
  sensitive_data: [
    "Действие затрагивает конфиденциальные данные.",
    "The action involves sensitive data.",
  ],
  destructive_change: [
    "Возможна потеря данных.",
    "The action may cause data loss.",
  ],
  policy_violation: [
    "Действие нарушает ограничение.",
    "The action violates a restriction.",
  ],
  other: ["Требуется ваше решение.", "Your decision is required."],
};
export function reviewReason(reason: string | undefined, locale: "ru" | "en") {
  if (!reason || !Object.hasOwn(reasons, reason)) return reason;
  return reasons[reason]![locale === "ru" ? 0 : 1];
}
