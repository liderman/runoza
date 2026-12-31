import { messagePair } from "@runoza/ui/language";
import type { Language } from "@runoza/ui/language";
import { localizedPair } from "@runoza/ui/language";
const reasons: Record<string, [string, string]> = {
  authorized_low_risk: messagePair("Authorized low-risk action."),
  unclear_scope: messagePair("The action may exceed the requested scope."),
  external_effect: messagePair("The action affects an external system."),
  sensitive_data: messagePair("The action involves sensitive data."),
  destructive_change: messagePair("The action may cause data loss."),
  policy_violation: messagePair("The action violates a restriction."),
  other: messagePair("Your decision is required."),
};
export function reviewReason(reason: string | undefined, locale: Language) {
  if (!reason || !Object.hasOwn(reasons, reason)) return reason;
  return localizedPair(locale, reasons[reason]!);
}
