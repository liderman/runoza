import type { Language } from "@runoza/ui/language";
import { translate, translatedLabels } from "@runoza/ui/language";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button, Disclosure, Flex, Text } from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import type {
  ChatRun,
  GenerationAttempt,
  GenerationAttemptsPage,
} from "@runoza/contracts";
import { chatText } from "./chat-locales.ts";

export function GenerationActivity({
  api,
  run,
  locale,
}: {
  api: IdentityClient;
  run: ChatRun;
  locale: Language;
}) {
  const ru = locale === "ru",
    active = run.status === "queued" || run.status === "running";
  const query = useInfiniteQuery({
    queryKey: ["generation-attempts", run.id, run.status, run.generation_calls],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      api.request<GenerationAttemptsPage>(
        `/runs/${run.id}/attempts?offset=${pageParam}`,
        "GET",
        undefined,
        { signal },
      ),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    enabled: (run.generation_calls ?? 0) > 0,
    refetchInterval: active ? 1000 : false,
    staleTime: 500,
  });
  if (!(run.generation_calls ?? 0)) return null;
  const page = query.data?.pages[0],
    attempts = query.data?.pages.flatMap((p) => p.attempts) ?? [];
  const kind: Record<GenerationAttempt["kind"], string> = ru
    ? {
        model: "Ответ модели",
        summary: "Сжатие контекста",
        retry: "Повтор запроса",
        continuation: "Продолжение текста",
      }
    : translatedLabels(locale, {
        model: "Model response",
        summary: "Context summary",
        retry: "Request retry",
        continuation: "Text continuation",
      });
  const status: Record<GenerationAttempt["status"], string> = ru
    ? {
        running: "Выполняется",
        completed: "Завершена",
        failed: "Ошибка",
        cancelled: "Отменена",
        interrupted: "Прервана",
      }
    : translatedLabels(locale, {
        running: "Running",
        completed: "Completed",
        failed: "Failed",
        cancelled: "Cancelled",
        interrupted: "Interrupted",
      });
  return (
    <Disclosure
      summary={
        (ru
          ? "Запросы последнего запуска: "
          : translate(locale, "Last run requests: ")) +
        (page?.used ?? run.generation_calls)
      }
    >
      <Flex direction="column" gap="spacing-2" paddingBlock="spacing-2">
        {(run.recovery_count ?? 0) > 0 && (
          <Text variant="caption-2">
            {ru
              ? `Попыток восстановления: ${run.recovery_count}. Текст сохранён. Инструменты не запускаются повторно.`
              : translate(
                  locale,
                  "Recovery attempts: {0}. Text is preserved. Tools are not replayed.",
                  run.recovery_count,
                )}
          </Text>
        )}
        <Text variant="caption-2" color="secondary">
          {ru
            ? "В статистику входят ответы, повторы и сжатие истории. Повторы и сжатие не расходуют шаги агента."
            : translate(
                locale,
                "Attempts include responses, retries and summaries. Retries and summaries do not use additional agent steps.",
              )}
        </Text>
        {query.isError && (
          <Flex gap="spacing-2">
            <Text color="warning">
              {ru
                ? "История попыток не обновлена"
                : translate(locale, "Attempt history could not be refreshed")}
            </Text>
            <Button size="s" onClick={() => void query.refetch()}>
              {ru ? "Обновить" : translate(locale, "Refresh")}
            </Button>
          </Flex>
        )}
        <ol
          aria-label={
            ru ? "История попыток" : translate(locale, "Attempt history")
          }
          className="run-plan-steps"
        >
          {attempts.map((a) => (
            <li key={a.id} value={a.ordinal}>
              <Text className="agent-wrap">
                {a.research_run_id
                  ? ru
                    ? "Исследователь · "
                    : translate(locale, "Researcher · ")
                  : ""}
                {kind[a.kind]} · {status[a.status]}
              </Text>
              {(a.reason || a.error_code) && (
                <Text as="div" variant="caption-2" className="agent-wrap">
                  {chatText(locale)(
                    a.status === "cancelled"
                      ? "RUN_CANCELLED"
                      : (a.error_code ?? a.reason!),
                  )}
                </Text>
              )}
              <Text as="div" color="secondary" variant="caption-2">
                {a.usage
                  ? `${a.usage.totalTokens} ${ru ? "токенов" : translate(locale, "tokens")}`
                  : ru
                    ? "Расход токенов не сообщён"
                    : translate(locale, "Token usage not reported")}{" "}
                · {ru ? "Лимит ответа" : translate(locale, "Output limit")}:{" "}
                {a.output_limit ??
                  (ru
                    ? "по умолчанию у провайдера"
                    : translate(locale, "provider default"))}
              </Text>
            </li>
          ))}
        </ol>
        {query.hasNextPage && (
          <Button
            size="s"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {ru ? "Ещё попытки" : translate(locale, "More attempts")}
          </Button>
        )}
      </Flex>
    </Disclosure>
  );
}
