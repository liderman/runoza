import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useId, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Dialog,
  Disclosure,
  Flex,
  Text,
} from "@gravity-ui/uikit";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import type {
  RollbackPreview,
  RollbackOperation,
  RollbackItem,
} from "@runoza/contracts";
import { chatText } from "./chat-locales.ts";
const code = (e: unknown) =>
  e instanceof IdentityApiError ? e.code : "ROLLBACK_UNAVAILABLE";
export function RollbackApplyConfirmation({
  api,
  runId,
  previewId,
  confirmation,
  preview,
  locale,
}: {
  api: IdentityClient;
  runId: string;
  previewId: string;
  confirmation: string;
  preview: RollbackPreview;
  locale: Language;
}) {
  const titleId = useId(),
    client = useQueryClient();
  const cancelFocus = useRef<HTMLButtonElement>(null);
  const [proposal, setProposal] = useState<{
      requestId: string;
      previewId: string;
      confirmation: string;
      preview: RollbackPreview;
    }>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string>(),
    [accepted, setAccepted] = useState(false);
  return (
    <>
      <Button
        view="outlined-danger"
        disabled={accepted}
        onClick={() => {
          setError(undefined);
          setProposal({
            requestId: crypto.randomUUID(),
            previewId,
            confirmation,
            preview,
          });
        }}
      >
        {translate(locale, "Apply rollback…")}
      </Button>
      {accepted && (
        <Text role="status">
          {translate(
            locale,
            "Rollback accepted. Follow the journal below for results.",
          )}
        </Text>
      )}
      <Dialog
        open={Boolean(proposal)}
        onOpenChange={(open) => {
          if (!open && !busy) setProposal(undefined);
        }}
        initialFocus={cancelFocus}
        aria-labelledby={titleId}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header
          id={titleId}
          caption={translate(locale, "Confirm file rollback")}
        />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3" minWidth="0">
            <Text>
              {translate(
                locale,
                "Only the listed files in this run’s workspace will be restored. Versions are checked again before writing. A failure may leave some files restored; the journal records the known outcome.",
              )}
            </Text>
            <Text className="agent-wrap">
              {proposal?.preview.target?.desktopWorkspaceId
                ? translate(locale, "Device · workspace ") +
                  proposal.preview.target.desktopWorkspaceId
                : translate(locale, "Server workspace")}
            </Text>
            {proposal?.preview.entries.map((e) => (
              <Flex
                key={e.path}
                direction="column"
                gap="spacing-1"
                minWidth="0"
              >
                <Text variant="subheader-1" className="agent-wrap">
                  {e.path}
                </Text>
                <Text className="agent-wrap" variant="caption-2">
                  {translate(locale, "Expected current revision: ")}
                  {e.afterHash}
                </Text>
                <Text className="agent-wrap" variant="caption-2">
                  {translate(locale, "Restore revision: ")}
                  {e.beforeHash}
                </Text>
              </Flex>
            ))}
            <Text>
              {translate(
                locale,
                "Chat history and shell effects are unchanged. Closing this dialog after confirmation does not stop the operation.",
              )}
            </Text>
            {error && <Alert theme="danger" title={chatText(locale)(error)} />}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer>
          <Flex gap="spacing-2" wrap="wrap">
            <Button
              ref={cancelFocus}
              disabled={busy}
              onClick={() => setProposal(undefined)}
            >
              {translate(locale, "Cancel")}
            </Button>
            <Button
              view="outlined-danger"
              loading={busy}
              disabled={busy || !proposal}
              onClick={async () => {
                if (!proposal) return;
                setBusy(true);
                setError(undefined);
                try {
                  await api.request(`/runs/${runId}/rollbacks`, "POST", {
                    requestId: proposal.requestId,
                    previewId: proposal.previewId,
                    confirmation: proposal.confirmation,
                  });
                  setAccepted(true);
                  setProposal(undefined);
                  await Promise.all([
                    client.invalidateQueries({
                      queryKey: ["rollback-history", runId],
                    }),
                    client.invalidateQueries({ queryKey: ["run-changes"] }),
                  ]);
                } catch (e) {
                  setError(code(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {translate(locale, "Confirm rollback of these files")}
            </Button>
          </Flex>
        </Dialog.Footer>
      </Dialog>
    </>
  );
}
export function RollbackHistory({
  api,
  runId,
  locale,
}: {
  api: IdentityClient;
  runId: string;
  locale: Language;
}) {
  const s = (r: string, e: string) =>
    locale === "ru" ? r : translate(locale, e);
  const query = useQuery({
    queryKey: ["rollback-history", runId],
    queryFn: ({ signal }) =>
      api.request<{ operations: RollbackOperation[]; canCancel: boolean }>(
        `/runs/${runId}/rollbacks`,
        "GET",
        undefined,
        { signal },
      ),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchInterval: 1000,
  });
  const [stopping, setStopping] = useState<string>(),
    [error, setError] = useState<string>();
  const status: Record<RollbackOperation["status"], string> = {
    queued: s(ruCopy.RollbackApply.Queued, "Queued"),
    running: translate(locale, "Restoring"),
    completed: translate(locale, "Files restored"),
    failed: translate(locale, "Rollback failed"),
    partial: translate(locale, "Partial or unknown outcome"),
    cancelled: translate(locale, "Cancelled before writing"),
    interrupted: translate(locale, "Interrupted · inspect results"),
  };
  const item: Record<RollbackItem["status"], string> = {
    planned: translate(locale, "Pending"),
    writing: translate(locale, "Write dispatched"),
    applied: translate(locale, "Restore acknowledged"),
    failed: translate(locale, "Write rejected"),
    unknown: s(ruCopy.RollbackApply["Outcome unknown"], "Outcome unknown"),
    skipped: translate(locale, "Not attempted"),
  };
  if (query.isError)
    return (
      <Alert
        theme="warning"
        title={chatText(locale)(code(query.error))}
        actions={
          <Button onClick={() => void query.refetch()}>
            {translate(locale, "Refresh journal")}
          </Button>
        }
      />
    );
  if (!query.data?.operations?.length) return null;
  return (
    <Flex direction="column" gap="spacing-2" minWidth="0">
      <Text variant="subheader-1">{translate(locale, "Rollback journal")}</Text>
      {error && <Alert theme="warning" title={chatText(locale)(error)} />}
      {query.data.operations.map((op) => (
        <Disclosure
          key={op.id}
          summary={`${status[op.status]} · ${new Date(op.created_at).toLocaleString(locale)}`}
          defaultExpanded
        >
          <Flex
            direction="column"
            gap="spacing-2"
            paddingBlock="spacing-2"
            minWidth="0"
          >
            {op.error_code && (
              <Text color="warning">{chatText(locale)(op.error_code)}</Text>
            )}
            {op.items.map((e) => (
              <Flex
                key={e.ordinal}
                direction="column"
                gap="spacing-1"
                minWidth="0"
              >
                <Text className="agent-wrap">
                  {e.path} · {item[e.status]}
                </Text>
                {e.error_code && (
                  <Text variant="caption-2" color="warning">
                    {chatText(locale)(e.error_code)}
                  </Text>
                )}
              </Flex>
            ))}
            {["partial", "interrupted"].includes(op.status) && (
              <Text>
                {translate(
                  locale,
                  "Do not replay blindly. Inspect files with unknown outcomes; acknowledged writes have already happened.",
                )}
              </Text>
            )}
            {query.data.canCancel &&
              ["queued", "running"].includes(op.status) && (
                <Button
                  disabled={Boolean(stopping) || op.cancel_requested}
                  loading={stopping === op.id}
                  onClick={async () => {
                    setStopping(op.id);
                    setError(undefined);
                    try {
                      await api.request(
                        `/runs/${runId}/rollbacks/${op.id}`,
                        "DELETE",
                      );
                      await query.refetch();
                    } catch (e) {
                      setError(code(e));
                    } finally {
                      setStopping(undefined);
                    }
                  }}
                >
                  {op.cancel_requested
                    ? translate(locale, "Stop requested")
                    : translate(locale, "Stop remaining writes")}
                </Button>
              )}
          </Flex>
        </Disclosure>
      ))}
    </Flex>
  );
}
