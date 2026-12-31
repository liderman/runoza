import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, Flex, Text } from "@gravity-ui/uikit";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import type { RollbackPreviewJob, RollbackReason } from "@runoza/contracts";
import { chatText } from "./chat-locales.ts";
import { RollbackApplyConfirmation } from "./RollbackApply.tsx";
export function RollbackPreview({
  api,
  runId,
  locale,
  onSelect,
}: {
  api: IdentityClient;
  runId: string;
  locale: Language;
  onSelect: (id: string) => void;
}) {
  const [id, setId] = useState<string>(),
    [starting, setStarting] = useState(false),
    [error, setError] = useState<string>();
  const active = useRef<string | undefined>(undefined);
  const endpoint = `/runs/${runId}/rollback-preview`;
  const query = useQuery({
    queryKey: ["rollback-preview", runId, id],
    enabled: Boolean(id),
    queryFn: ({ signal }) =>
      api.request<RollbackPreviewJob>(`${endpoint}/${id}`, "GET", undefined, {
        signal,
      }),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (q) =>
      q.state.error ? false : q.state.data?.status === "completed" ? 5000 : 500,
  });
  const pending =
    starting ||
    Boolean(
      id &&
        !query.isError &&
        (!query.data || ["queued", "running"].includes(query.data.status)),
    );
  useEffect(() => {
    if (query.data && !["queued", "running"].includes(query.data.status))
      active.current = undefined;
  }, [query.data]);
  useEffect(
    () => () => {
      const pendingId = active.current;
      active.current = undefined;
      if (pendingId)
        void api.request(`${endpoint}/${pendingId}`, "DELETE").catch(() => {});
    },
    [api, endpoint],
  );
  const reason: Record<RollbackReason, string> = {
    matched: translate(locale, "Current file matches the last saved revision."),
    changed: translate(locale, "Contents changed after the recorded write."),
    unconfirmed: translate(locale, "The write was not confirmed."),
    shell: translate(locale, "Shell effects are not supported."),
    unsupported_operation: translate(
      locale,
      "Only replacement of an existing file is supported.",
    ),
    invalid_path: translate(locale, "The path cannot be read safely."),
    target_changed: translate(
      locale,
      "This change belongs to a different workspace.",
    ),
    revision_unavailable: translate(locale, "Saved revisions are unavailable."),
    revision_invalid: translate(
      locale,
      "Saved revision integrity could not be verified.",
    ),
    non_text: translate(locale, "Only UTF-8 text files are supported."),
    broken_chain: translate(
      locale,
      "The change sequence is ambiguous or incomplete.",
    ),
    current_unavailable: translate(
      locale,
      "The current file could not be read safely.",
    ),
  };
  const result = !query.isError ? query.data?.result : null;
  const failure =
    error ??
    (query.isError
      ? query.error instanceof IdentityApiError
        ? query.error.code
        : "ROLLBACK_UNAVAILABLE"
      : query.data?.error_code);
  return (
    <Flex direction="column" gap="spacing-2" minWidth="0">
      <Button
        disabled={pending}
        loading={starting}
        onClick={async () => {
          setStarting(true);
          setError(undefined);
          setId(undefined);
          const requestId = crypto.randomUUID();
          active.current = requestId;
          try {
            await api.request(endpoint, "POST", { requestId });
            if (active.current !== requestId) {
              await api.request(`${endpoint}/${requestId}`, "DELETE");
              return;
            }
            setId(requestId);
          } catch (e) {
            setError(
              e instanceof IdentityApiError ? e.code : "ROLLBACK_UNAVAILABLE",
            );
            active.current = undefined;
          } finally {
            setStarting(false);
          }
        }}
      >
        {translate(locale, "Preview rollback of entire run")}
      </Button>
      {pending && (
        <Flex direction="column" gap="spacing-2">
          <Text role="status">
            {translate(locale, "Checking current files…")}
          </Text>
          <Button
            onClick={async () => {
              if (!active.current) return;
              try {
                await api.request(`${endpoint}/${active.current}`, "DELETE");
                active.current = undefined;
                setId(undefined);
                setError("ROLLBACK_CANCELLED");
              } catch (e) {
                setError(
                  e instanceof IdentityApiError
                    ? e.code
                    : "ROLLBACK_UNAVAILABLE",
                );
              }
            }}
          >
            {translate(locale, "Cancel check")}
          </Button>
        </Flex>
      )}
      {failure && <Alert theme="warning" title={chatText(locale)(failure)} />}
      {result && (
        <>
          {id && query.data?.confirmation && result.allSafe && (
            <RollbackApplyConfirmation
              api={api}
              runId={runId}
              previewId={id}
              confirmation={query.data.confirmation}
              preview={result}
              locale={locale}
            />
          )}
          <Text variant="caption-2">
            {translate(locale, "Checked: ")}
            {new Date(result.checkedAt).toLocaleString(locale)}
          </Text>
          <Text>
            {translate(
              locale,
              "Previewing does not write files. Matches describe the time of the check; applying requires separate confirmation and a new check. Shell effects and chat history are not rolled back.",
            )}
          </Text>
          <Text color={result.allSafe ? "positive" : "warning"}>
            {!result.entries.length
              ? translate(locale, "No saved changes.")
              : result.allSafe
                ? translate(locale, "All listed files matched.")
                : translate(
                    locale,
                    "Conflicts or unsupported entries remain. The overall rollback is not ready.",
                  )}
          </Text>
          {result.entries.map((entry, i) => (
            <Flex
              key={i}
              direction="column"
              gap="spacing-1"
              minWidth="0"
              role="group"
              aria-label={entry.path || translate(locale, "Shell effects")}
            >
              <Text variant="subheader-1" className="agent-wrap">
                {entry.path || translate(locale, "Shell effects")}
              </Text>
              <Text color={entry.status === "safe" ? "positive" : "warning"}>
                {entry.status === "safe"
                  ? translate(locale, "Matched at check time")
                  : entry.status === "conflicting"
                    ? translate(locale, "Conflict")
                    : translate(locale, "Unsupported")}
              </Text>
              <Text>{reason[entry.reason]}</Text>
              <Text variant="caption-2" className="agent-wrap">
                {translate(locale, "Before: ")}
                {entry.beforeHash?.slice(0, 12) ?? "—"} ·{" "}
                {translate(locale, "After: ")}
                {entry.afterHash?.slice(0, 12) ?? "—"} ·{" "}
                {translate(locale, "Current: ")}
                {entry.currentHash?.slice(0, 12) ?? "—"}
              </Text>
              <Flex gap="spacing-1" wrap="wrap">
                <Button
                  size="s"
                  view="flat"
                  onClick={() => onSelect(entry.changeIds[0]!)}
                >
                  {translate(locale, "Original change")}
                </Button>
                {entry.changeIds.length > 1 && (
                  <Button
                    size="s"
                    view="flat"
                    onClick={() => onSelect(entry.changeIds.at(-1)!)}
                  >
                    {translate(locale, "Last change")}
                  </Button>
                )}
              </Flex>
            </Flex>
          ))}
        </>
      )}
    </Flex>
  );
}
