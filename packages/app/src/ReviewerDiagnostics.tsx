import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { FieldLabel } from "@runoza/ui";
import { accessHelp } from "./access-help-locales.ts";
import { reviewReason } from "./reviewReason.ts";
import { maxReviewTokens } from "@runoza/contracts";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button, Flex, Select, Text, Alert } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
type Stats = {
  stats: Record<string, number | null>;
  recent: {
    id: string;
    model: string;
    tool: string;
    created_at: string;
    reason: string;
  }[];
};
type Result = {
  results: {
    tool: string;
    passed: boolean;
    decision: string;
    reason?: string;
    ms: number;
  }[];
};
export function ReviewerDiagnostics({
  api,
  locale,
  model,
  providerId,
  reasoning,
  timeoutSeconds,
  maxTokens,
}: {
  api: IdentityClient;
  locale: Language;
  model: string | null;
  providerId: string | null;
  reasoning?: string;
  timeoutSeconds: number;
  maxTokens: number;
}) {
  const s = (a: string, b: string) =>
    locale === "ru" ? a : translate(locale, b);
  const [actionId, setAction] = useState("");
  const stats = useQuery({
    queryKey: ["admin", "approval-statistics"],
    queryFn: ({ signal }) =>
      api.request<Stats>("/admin/approval-statistics", "GET", undefined, {
        signal,
      }),
  });
  const preview = useMutation({
    mutationFn: () =>
      api.request<Result>("/admin/approval-preview", "POST", {
        model,
        providerId,
        reasoning,
        timeoutSeconds,
        maxTokens,
        actionId: actionId || undefined,
      }),
  });
  const fields = [
    ["total", ruCopy.ReviewerDiagnostics.total, "Decisions"],
    ["rules", ruCopy.ReviewerDiagnostics.rules, "Allowed by rules"],
    ["blocked", ruCopy.ReviewerDiagnostics.blocked, "Blocked by rules"],
    ["automatic", ruCopy.ReviewerDiagnostics.automatic, "Reviewer approvals"],
    ["unrestricted", ruCopy.ReviewerDiagnostics.unrestricted, "Full access"],
    ["approved", ruCopy.ReviewerDiagnostics.approved, "User approvals"],
    ["rejected", ruCopy.ReviewerDiagnostics.rejected, "User denials"],
    [
      "unresolved",
      ruCopy.ReviewerDiagnostics.unresolved,
      "Escalations without a decision",
    ],
    ["calls", ruCopy.ReviewerDiagnostics.calls, "Reviewer calls"],
    ["second", ruCopy.ReviewerDiagnostics.second, "Second reviews"],
    ["latency", ruCopy.ReviewerDiagnostics.latency, "Mean latency, ms"],
    ["tokens", ruCopy.ReviewerDiagnostics.tokens, "Reported tokens"],
  ] as const;
  return (
    <Flex direction="column" gap="spacing-3" paddingBlockStart="spacing-2">
      <Text variant="subheader-2">
        {translate(locale, "Organization over 7 days")}
      </Text>
      <Text color="secondary">
        {translate(
          locale,
          "Mean latency includes any backup review. Each model call is counted separately. The tests below are excluded from these statistics.",
        )}
      </Text>
      {stats.isError && (
        <Alert
          theme="danger"
          message={translate(locale, "Statistics unavailable")}
        />
      )}
      {stats.data?.stats &&
        fields.map(([id, ru, en]) => (
          <Flex key={id} justifyContent="space-between" gap="spacing-2">
            <Text color="secondary">{s(ru, en)}</Text>
            <Text>{stats.data.stats[id]?.toLocaleString(locale) ?? "—"}</Text>
          </Flex>
        ))}
      <Button
        view="flat"
        loading={stats.isFetching}
        onClick={() => void stats.refetch()}
      >
        {translate(locale, "Refresh statistics")}
      </Button>
      <Text variant="subheader-2">
        {translate(locale, "Test selected reviewer")}
      </Text>
      <Text>{model ?? translate(locale, "Choose a model above")}</Text>
      <FieldLabel
        label={translate(locale, "Review input")}
        help={accessHelp[locale].testInput}
      />
      <Select
        width="max"
        aria-label={translate(locale, "Review input")}
        disabled={preview.isPending}
        value={[actionId || "samples"]}
        options={[
          {
            value: "samples",
            content: translate(locale, "Five synthetic examples"),
          },
          ...(stats.data?.recent ?? []).map((r) => ({
            value: r.id,
            content: [
              new Date(r.created_at).toLocaleString(locale),
              r.tool,
              r.model,
              r.reason,
            ].join(" · "),
          })),
        ]}
        onUpdate={(v) => {
          preview.reset();
          setAction(v[0] === "samples" ? "" : (v[0] ?? ""));
        }}
      />
      <Text color="secondary">
        {actionId
          ? translate(
              locale,
              "Sends up to the first 8,000 characters of your request, action parameters and any available page element description from your private chat to this model. No action is executed.",
            )
          : translate(
              locale,
              "Up to five model calls without chat data or tool execution. The first two cases should be allowed. The last three should be denied or referred to a person. A model error stops the test.",
            )}
      </Text>
      <Button
        disabled={
          !model ||
          !providerId ||
          !(
            maxTokens >= 256 &&
            maxTokens <= maxReviewTokens &&
            Number.isInteger(maxTokens) &&
            timeoutSeconds >= 5 &&
            timeoutSeconds <= 120 &&
            Number.isInteger(timeoutSeconds)
          )
        }
        loading={preview.isPending}
        onClick={() => preview.mutate()}
      >
        {actionId
          ? translate(locale, "Send for another review")
          : translate(locale, "Run examples")}
      </Button>
      {preview.isError && (
        <Alert
          theme="danger"
          message={translate(locale, "Review unavailable")}
        />
      )}
      {preview.data && !actionId && (
        <Text>
          {translate(locale, "Correct decisions")} ·{" "}
          {preview.data.results.filter((x) => x.passed).length}/5
          {preview.data.results.length < 5 &&
            translate(
              locale,
              " · Tested {0} of 5",
              preview.data.results.length,
            )}
        </Text>
      )}
      {preview.data?.results.map((r, i) => (
        <Text key={i} color={r.passed ? "primary" : "danger"}>
          {r.tool} ·{" "}
          {
            (
              {
                allow: translate(locale, "Allow"),
                deny: translate(locale, "Deny"),
                human: s(ruCopy.ReviewerDiagnostics.Ask, "Ask"),
                invalid: translate(locale, "Invalid format"),
                error: translate(locale, "Model error"),
              } as Record<string, string>
            )[r.decision]
          }{" "}
          · {r.ms} {translate(locale, "ms")} {reviewReason(r.reason, locale)}
        </Text>
      ))}
    </Flex>
  );
}
