import { FieldLabel } from "@runoza/ui";
import { accessHelp } from "./access-help.ts";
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
  locale: "ru" | "en";
  model: string | null;
  providerId: string | null;
  reasoning?: string;
  timeoutSeconds: number;
  maxTokens: number;
}) {
  const s = (a: string, b: string) => (locale === "ru" ? a : b);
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
    ["total", "Решений", "Decisions"],
    ["rules", "Разрешено правилами", "Allowed by rules"],
    ["blocked", "Запрещено правилами", "Blocked by rules"],
    ["automatic", "Разрешил арбитр", "Reviewer approvals"],
    ["unrestricted", "Полный доступ", "Full access"],
    ["approved", "Одобрил пользователь", "User approvals"],
    ["rejected", "Отклонил пользователь", "User denials"],
    ["unresolved", "Передано без решения", "Escalations without a decision"],
    ["calls", "Вызовы арбитров", "Reviewer calls"],
    ["second", "Повторные проверки", "Second reviews"],
    ["latency", "Среднее время, мс", "Mean latency, ms"],
    ["tokens", "Токены по данным провайдера", "Reported tokens"],
  ] as const;
  return (
    <Flex direction="column" gap="spacing-3" paddingBlockStart="spacing-2">
      <Text variant="subheader-2">
        {s("Организация за 7 дней", "Organization over 7 days")}
      </Text>
      {stats.isError && (
        <Alert
          theme="danger"
          message={s("Статистика недоступна", "Statistics unavailable")}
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
        {s("Обновить статистику", "Refresh statistics")}
      </Button>
      <Text variant="subheader-2">
        {s("Проверить выбранного арбитра", "Test selected reviewer")}
      </Text>
      <Text>{model ?? s("Выберите модель выше", "Choose a model above")}</Text>
      <FieldLabel
        label={s("Данные проверки", "Review input")}
        help={accessHelp[locale].testInput}
      />
      <Select
        width="max"
        aria-label={s("Данные проверки", "Review input")}
        disabled={preview.isPending}
        value={[actionId || "samples"]}
        options={[
          {
            value: "samples",
            content: s("Пять учебных примеров", "Five synthetic examples"),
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
          ? s(
              "Выбранной модели будут переданы исходный запрос, параметры действия и описание элемента из вашего личного чата. История не воспроизводится полностью. Действие не выполняется.",
              "Sends the original request, parameters and element description from your own private chat to this model. Partial history only. No action is executed.",
            )
          : s(
              "До пяти запросов к модели. Без данных чатов и выполнения действий. Результат не меняет настройки.",
              "Up to five model calls without chat data or tool execution. Settings remain unchanged.",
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
          ? s("Отправить на повторную проверку", "Send for another review")
          : s("Проверить на примерах", "Run examples")}
      </Button>
      {preview.isError && (
        <Alert
          theme="danger"
          message={s("Проверка недоступна", "Review unavailable")}
        />
      )}
      {preview.data && !actionId && (
        <Text>
          {s("Верных решений", "Correct decisions")} ·{" "}
          {preview.data.results.filter((x) => x.passed).length}/5
        </Text>
      )}
      {preview.data?.results.map((r, i) => (
        <Text key={i} color={r.passed ? "primary" : "danger"}>
          {r.tool} ·{" "}
          {
            (
              {
                allow: s("Разрешить", "Allow"),
                deny: s("Отклонить", "Deny"),
                human: s("Спросить", "Ask"),
                invalid: s("Ошибка формата", "Invalid format"),
                error: s("Ошибка модели", "Model error"),
              } as Record<string, string>
            )[r.decision]
          }{" "}
          · {r.ms} {s("мс", "ms")} {reviewReason(r.reason, locale)}
        </Text>
      ))}
    </Flex>
  );
}
