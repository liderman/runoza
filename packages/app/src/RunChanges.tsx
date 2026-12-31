import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { FieldHelp } from "@runoza/ui";
import { RevisionComposerContext } from "./revision-composer.tsx";

import {
  referenceInput,
  MAX_REFERENCE_LINES,
  type ResolvedRevisionReference,
} from "@runoza/contracts";
import { chatText } from "./chat-locales.ts";
import {
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Dialog,
  Disclosure,
  Flex,
  Loader,
  Text,
  TextInput,
  Select,
} from "@gravity-ui/uikit";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import type {
  ChatRun,
  RevisionDiff,
  RunChangesPage,
  WorkspaceChange,
} from "@runoza/contracts";

type Locale = Language;
type Position = {
  selected?: string;
  scroll?: number;
  listScroll?: number;
  pages?: number;
  allRun?: boolean;
};
export const changeTools = new Set([
  "execute",
  "write_file",
  "edit_file",
  "files_export",
  "skills_copy",
]);
export function changeState(change: WorkspaceChange, locale: Locale) {
  if (change.coverage === "bounded_shell_observation")
    return translate(locale, "Partial shell observation");
  if (change.coverage === "observed_shell")
    return translate(locale, "Observed change · authorship unconfirmed");
  if (change.status === "prepared")
    return translate(locale, "Prepared · execution unconfirmed");
  if (change.status === "unknown") return translate(locale, "Outcome unknown");
  if (change.status === "failed") return translate(locale, "Change failed");
  if (change.status === "completed")
    return translate(locale, "Write confirmed");
  return translate(locale, "Partial observation");
}

/** Each entry point retains only navigation state; revision bytes are discarded on close. */
export function RunChangesButton({
  api,
  run,
  locale,
  actionId,
}: {
  api: IdentityClient;
  run: ChatRun;
  locale: Locale;
  actionId?: string;
}) {
  const [open, setOpen] = useState(false);
  const position = useRef<Position>({});
  const captionId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const restorePending = useRef(false);
  const changeOpen = (next: boolean, restore = true) => {
    restorePending.current = !next && restore;
    const previousFocus = document.activeElement;
    setOpen(next);
    // Revision content unmounts immediately on close to drop sensitive caches.
    // Restore the trigger explicitly, without scrolling or stealing moved focus.
    if (!next && restore)
      requestAnimationFrame(() => {
        if (
          restorePending.current &&
          (document.activeElement === document.body ||
            document.activeElement === previousFocus)
        )
          trigger.current?.focus({ preventScroll: true });
        restorePending.current = false;
      });
  };
  useEffect(() => {
    restorePending.current = false;
    setOpen(false);
    position.current = {};
  }, [api, run.id, run.conversation_id, actionId]);
  const title = translate(locale, "File changes");
  return (
    <>
      <Button
        ref={trigger}
        size="s"
        view="flat"
        onClick={() => changeOpen(true)}
      >
        {title}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value, _event, reason) =>
          changeOpen(value, reason !== "outside-press")
        }
        aria-labelledby={captionId}
        fullWidth
        maxWidth="l"
        returnFocus={false}
      >
        <Dialog.Header caption={title} id={captionId} />
        <Dialog.Body>
          {open && (
            <RunChanges
              key={`${run.conversation_id}:${run.id}:${actionId ?? "all"}`}
              api={api}
              run={run}
              locale={locale}
              actionId={actionId}
              onDiscuss={() => changeOpen(false, false)}
              position={position.current}
            />
          )}
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Back to work")}
          onClickButtonCancel={() => changeOpen(false)}
        />
      </Dialog>
    </>
  );
}

function RunChanges({
  onDiscuss,
  api,
  run,
  locale,
  actionId,
  position,
}: {
  onDiscuss: () => void;
  api: IdentityClient;
  run: ChatRun;
  locale: Locale;
  actionId?: string;
  position: Position;
}) {
  const [filter, setFilter] = useState(position.allRun ? undefined : actionId);
  const restorePages = useRef(position.pages ?? 1);
  const [selected, setSelected] = useState(position.selected);
  const listRef = useRef<HTMLDivElement>(null);
  const query = useInfiniteQuery({
    queryKey: ["run-changes", run.conversation_id, run.id, filter],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      api.request<RunChangesPage>(
        `/runs/${run.id}/changes?offset=${pageParam}${filter ? "&actionId=" + encodeURIComponent(filter) : ""}`,
        "GET",
        undefined,
        { signal },
      ),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
    // Revalidate even completed history: project access and retention can change.
    refetchInterval: 5000,
  });
  useEffect(() => {
    const count = query.data?.pages.length ?? 0;
    if (count) position.pages = Math.max(position.pages ?? 1, count);
    if (
      count &&
      count < restorePages.current &&
      query.hasNextPage &&
      !query.isFetching &&
      !query.isError
    )
      void query.fetchNextPage();
  }, [
    query.data,
    query.hasNextPage,
    query.isFetching,
    query.isError,
    query.fetchNextPage,
    position,
  ]);
  const changes = query.data?.pages.flatMap((p) => p.changes) ?? [];
  const choice = changes.find((c) => c.id === selected);
  const status = query.data?.pages[0]?.status ?? run.status;
  const active = ["queued", "running"].includes(status);
  const choose = (id: string) => {
    if (selected !== id) position.scroll = 0;
    position.selected = id;
    setSelected(id);
  };
  useEffect(() => {
    if (filter && !selected && changes.length)
      choose((changes.find((c) => c.path) ?? changes[0]!).id);
  }, [filter, selected, changes]);
  const restoredList = useRef(false);
  useLayoutEffect(() => {
    if (
      listRef.current &&
      !restoredList.current &&
      ((query.data?.pages.length ?? 0) >= restorePages.current ||
        !query.hasNextPage)
    ) {
      listRef.current.scrollTop = position.listScroll ?? 0;
      restoredList.current = true;
    }
  });
  if (query.isError)
    return (
      <Alert
        theme="warning"
        title={translate(locale, "Journal unavailable. Check access or retry.")}
        actions={
          <Button onClick={() => void query.refetch()}>
            {translate(locale, "Retry")}
          </Button>
        }
      />
    );
  if (!query.data)
    return (
      <Flex gap="spacing-2" role="status">
        <Loader size="s" />
        <Text>{translate(locale, "Loading journal…")}</Text>
      </Flex>
    );
  return (
    <Flex direction="column" gap="spacing-3">
      <Text variant="caption-2" color="secondary">
        {translate(
          locale,
          "New changes retain paths and hashes. Earlier saved versions can still be compared.",
        )}
      </Text>
      <Text variant="caption-2">
        {active
          ? translate(locale, "Partial journal · run still active")
          : translate(locale, "Run ended · journal coverage may be incomplete")}
      </Text>
      {filter && (
        <Button
          size="s"
          onClick={() => {
            position.allRun = true;
            position.pages = 1;
            restorePages.current = 1;
            position.listScroll = 0;
            restoredList.current = false;
            setFilter(undefined);
            setSelected(undefined);
            position.selected = undefined;
            position.scroll = 0;
          }}
        >
          {translate(locale, "All run changes")}
        </Button>
      )}
      {!changes.length ? (
        <Text>
          {translate(
            locale,
            "No saved entries. This does not prove the workspace was unchanged.",
          )}
        </Text>
      ) : (
        <div className="run-changes-layout">
          <div
            className="run-changes-list"
            ref={listRef}
            onScroll={(e) => {
              position.listScroll = e.currentTarget.scrollTop;
            }}
            role="region"
            aria-label={translate(locale, "Change entries")}
          >
            <Flex direction="column" gap="spacing-2">
              {changes.map((change) => (
                <div className="run-change-entry" key={change.id}>
                  <Button
                    view={selected === change.id ? "outlined" : "flat"}
                    className="run-change-select"
                    selected={selected === change.id}
                    onClick={() => choose(change.id)}
                  >
                    <span className="run-change-path">
                      {change.path || translate(locale, "Shell observation")}
                    </span>
                  </Button>
                  <Text
                    as="div"
                    variant="caption-2"
                    color={
                      change.status === "unknown" || change.status === "failed"
                        ? "warning"
                        : "secondary"
                    }
                  >
                    {changeState(change, locale)}
                  </Text>
                  <Text as="div" variant="caption-2" color="secondary">
                    {new Date(change.created_at).toLocaleString(locale)}
                  </Text>
                  {!change.content_available && (
                    <Text as="div" variant="caption-2" color="secondary">
                      {translate(locale, "Saved diff unavailable")}
                    </Text>
                  )}
                </div>
              ))}
              {query.hasNextPage && (
                <Button
                  loading={query.isFetchingNextPage}
                  disabled={query.isFetching}
                  onClick={() => void query.fetchNextPage()}
                >
                  {translate(locale, "Show more")}
                </Button>
              )}
            </Flex>
          </div>
          <div className="run-changes-detail">
            {choice ? (
              <ChangePreview
                key={choice.id}
                api={api}
                conversationId={run.conversation_id}
                onDiscuss={onDiscuss}
                runId={run.id}
                change={choice}
                locale={locale}
                position={position}
              />
            ) : (
              <Text color="secondary">
                {translate(locale, "Select an entry to load its saved diff.")}
              </Text>
            )}
          </div>
        </div>
      )}
    </Flex>
  );
}
function ChangePreview({
  conversationId,
  onDiscuss,
  api,
  runId,
  change,
  locale,
  position,
}: {
  conversationId: string;
  onDiscuss: () => void;
  api: IdentityClient;
  runId: string;
  change: WorkspaceChange;
  locale: Locale;
  position: Position;
}) {
  const composer = useContext(RevisionComposerContext);
  const canDiscuss = composer?.conversationId === conversationId;
  const [side, setSide] = useState<"before" | "after">(
    change.after_hash ? "after" : "before",
  );
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [adding, setAdding] = useState(false);
  const [referenceError, setReferenceError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      request.current?.abort();
    },
    [],
  );
  const selectLine = (
    nextSide: "before" | "after",
    line: number,
    extend: boolean,
  ) => {
    setReferenceError(undefined);
    if (extend && nextSide === side && start) {
      setStart(String(Math.min(Number(start), line)));
      setEnd(String(Math.max(Number(start), line)));
    } else {
      setSide(nextSide);
      setStart(String(line));
      setEnd(String(line));
    }
  };
  const rangeValid =
    Number.isInteger(Number(start)) &&
    Number.isInteger(Number(end)) &&
    Number(start) >= 1 &&
    Number(end) >= Number(start) &&
    Number(end) <= 4000 &&
    Number(end) - Number(start) < MAX_REFERENCE_LINES;
  async function discuss() {
    if (!canDiscuss || composer.disabled || !rangeValid || adding) return;
    const hash = side === "before" ? change.before_hash : change.after_hash;
    if (!hash) return;
    const controller = new AbortController();
    request.current = controller;
    setAdding(true);
    setReferenceError(undefined);
    try {
      const resolved = await api.request<ResolvedRevisionReference>(
        `/conversations/${conversationId}/revision-references/resolve`,
        "POST",
        {
          runId,
          changeId: change.id,
          side,
          hash,
          startLine: Number(start),
          endLine: Number(end),
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const { excerpt: _excerpt, ...reference } = resolved;
      if (
        JSON.stringify(referenceInput(reference)) !==
          JSON.stringify(
            referenceInput({
              runId,
              changeId: change.id,
              side,
              hash,
              startLine: Number(start),
              endLine: Number(end),
            }),
          ) ||
        reference.path !== change.path
      )
        throw new Error("mismatch");
      if (composer.add(reference)) onDiscuss();
    } catch (error) {
      if (!controller.signal.aborted)
        setReferenceError(
          error instanceof IdentityApiError
            ? error.code
            : "REVISION_UNAVAILABLE",
        );
    } finally {
      if (!controller.signal.aborted) setAdding(false);
    }
  }
  const region = useRef<HTMLDivElement>(null),
    restored = useRef(false);
  const query = useQuery({
    queryKey: ["revision-diff", runId, change.id],
    queryFn: ({ signal }) =>
      api.request<RevisionDiff>(
        `/runs/${runId}/changes/${change.id}/diff`,
        "GET",
        undefined,
        { signal },
      ),
    enabled: change.content_available,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
  });
  useLayoutEffect(() => {
    if (region.current && !restored.current && query.data) {
      region.current.scrollTop = position.scroll ?? 0;
      restored.current = true;
    }
  }, [query.data, position]);
  const evidence =
    change.coverage === "observed_shell" ||
    change.coverage === "bounded_shell_observation";
  const diff = query.data;
  const mismatch =
    diff &&
    (diff.path !== change.path ||
      diff.beforeHash !== change.before_hash ||
      diff.afterHash !== change.after_hash);
  return (
    <Flex direction="column" gap="spacing-3">
      <Text variant="subheader-1" className="agent-wrap">
        {change.path || translate(locale, "Shell observation")}
      </Text>
      <Text color={change.status === "completed" ? "secondary" : "warning"}>
        {changeState(change, locale)}
      </Text>
      {change.status !== "completed" && !evidence && (
        <Text>
          {translate(
            locale,
            "These versions describe the prepared change; its application is not confirmed.",
          )}
        </Text>
      )}
      <Text variant="caption-2" color="secondary">
        {change.workspace.kind === "desktop"
          ? translate(locale, "Saved local workspace")
          : change.workspace.kind === "server"
            ? translate(locale, "Saved server workspace")
            : translate(locale, "Workspace location not recorded")}
      </Text>
      <Disclosure summary={translate(locale, "Versions and source")}>
        <Flex direction="column" gap="spacing-1" className="agent-wrap">
          <Text variant="caption-2">
            {translate(locale, "Action")}: {change.action_id}
          </Text>
          {change.workspace.desktopWorkspaceId && (
            <Text variant="caption-2">
              Workspace: {change.workspace.desktopWorkspaceId}
            </Text>
          )}
          <Text variant="caption-2">
            {translate(locale, "Before")}:{" "}
            {change.before_hash ?? translate(locale, "no revision")}
          </Text>
          <Text variant="caption-2">
            {translate(locale, "After")}:{" "}
            {change.after_hash ?? translate(locale, "no revision")}
          </Text>
        </Flex>
      </Disclosure>
      {!change.content_available ? (
        <Text>
          {evidence
            ? translate(
                locale,
                "Observation is partial: only hashes of sampled files were saved. Creation, deletion and changes outside the sample may be missing; authorship is unconfirmed.",
              )
            : translate(
                locale,
                "Historical versions were not saved or have expired. The current file is not substituted.",
              )}
        </Text>
      ) : query.isError || mismatch ? (
        <Alert
          theme="warning"
          title={
            (query.error instanceof IdentityApiError &&
              query.error.code === "REVISION_INVALID") ||
            mismatch
              ? translate(
                  locale,
                  "Saved revisions failed integrity validation.",
                )
              : translate(
                  locale,
                  "Could not load diff. The revision may have been deleted or access changed.",
                )
          }
          actions={
            <Button onClick={() => void query.refetch()}>
              {translate(locale, "Retry")}
            </Button>
          }
        />
      ) : !diff ? (
        <Text role="status">
          {translate(locale, "Loading saved revisions…")}
        </Text>
      ) : diff.status !== "available" ? (
        <Text>
          {diff.status === "binary"
            ? translate(
                locale,
                "Binary content or non-UTF-8 encoding. Text diff unavailable.",
              )
            : translate(
                locale,
                "Comparison exceeds the safe size or complexity for this view. Saved revisions can be downloaded.",
              )}
        </Text>
      ) : (
        <>
          {canDiscuss && (
            <Flex direction="column" gap="spacing-2">
              <Text variant="caption-2">
                {translate(
                  locale,
                  "Choose a line number; Shift extends the range. Up to 100 lines per reference.",
                )}
              </Text>
              <Flex
                gap="spacing-2"
                wrap="wrap"
                className="revision-range-controls"
              >
                <Select
                  aria-label={translate(locale, "Diff side")}
                  value={[side]}
                  disabled={adding}
                  options={[
                    {
                      value: "before",
                      content: translate(locale, "Before"),
                      disabled: !change.before_hash,
                    },
                    {
                      value: "after",
                      content: translate(locale, "After"),
                      disabled: !change.after_hash,
                    },
                  ]}
                  onUpdate={(values) => {
                    setSide(values[0] as "before" | "after");
                    setStart("");
                    setEnd("");
                  }}
                />
                <FieldHelp
                  label={translate(locale, "Diff side")}
                  help={translate(
                    locale,
                    "Before uses the original text. After uses the edited text. Switching sides clears the range. The reference uses the saved revision.",
                  )}
                />
                <TextInput
                  type="number"
                  value={start}
                  disabled={adding}
                  onUpdate={setStart}
                  label={translate(locale, "From")}
                  controlProps={{
                    "aria-label": translate(locale, "First line"),
                    min: 1,
                    max: 4000,
                  }}
                />
                <TextInput
                  type="number"
                  value={end}
                  disabled={adding}
                  onUpdate={setEnd}
                  label={translate(locale, "To")}
                  controlProps={{
                    "aria-label": translate(locale, "Last line"),
                    min: 1,
                    max: 4000,
                  }}
                />
                <FieldHelp
                  label={translate(locale, "Line range")}
                  help={translate(
                    locale,
                    "Enter the first and last lines, inclusive, from 1 to 4,000. Repeat the number for one line. A reference holds up to 100 lines and 16 KiB. Add your question before sending.",
                  )}
                />
                <Button
                  loading={adding}
                  disabled={!rangeValid || composer?.disabled}
                  onClick={() => void discuss()}
                >
                  {translate(locale, "Discuss selection")}
                </Button>
              </Flex>
              {referenceError && (
                <Alert
                  theme="warning"
                  title={chatText(locale)(referenceError)}
                />
              )}
            </Flex>
          )}
          <Text>
            {translate(locale, "Lines in saved comparison")}: +{diff.additions}{" "}
            / −{diff.deletions}
          </Text>
          {(diff.beforeHash === null || diff.afterHash === null) && (
            <Text>
              {diff.beforeHash === null
                ? translate(locale, "File creation")
                : translate(locale, "File deletion")}
            </Text>
          )}
          {(diff.beforeBOM || diff.afterBOM) && (
            <Text variant="caption-2">
              BOM: {translate(locale, "before")} {diff.beforeBOM ? "✓" : "—"},{" "}
              {translate(locale, "after")} {diff.afterBOM ? "✓" : "—"}
            </Text>
          )}
          {!diff.hunks.length ? (
            <Text>
              {diff.beforeHash === null || diff.afterHash === null
                ? translate(locale, "Empty file: no lines to compare.")
                : translate(locale, "Revision contents are identical.")}
            </Text>
          ) : (
            <div
              ref={region}
              className="run-change-diff"
              role="region"
              aria-label={translate(locale, "Saved diff")}
              tabIndex={0}
              onScroll={(e) => {
                position.scroll = e.currentTarget.scrollTop;
              }}
            >
              <table>
                <caption className="agent-sr-only">
                  {translate(
                    locale,
                    "Removed lines have a minus, added lines a plus. Left line numbers refer to before, right numbers to after.",
                  )}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{translate(locale, "Before")}</th>
                    <th scope="col">{translate(locale, "After")}</th>
                    <th scope="col">{translate(locale, "Change")}</th>
                    <th scope="col">{translate(locale, "Content")}</th>
                  </tr>
                </thead>
                {diff.hunks.map((hunk, index) => (
                  <tbody key={index}>
                    <tr className="run-diff-hunk">
                      <th colSpan={4} scope="rowgroup">
                        @@ −{hunk.beforeStart},{hunk.beforeCount} +
                        {hunk.afterStart},{hunk.afterCount} @@
                      </th>
                    </tr>
                    {hunk.lines.map((line, row) => (
                      <tr key={row} className={`run-diff-${line.kind}`}>
                        {(["before", "after"] as const).map((lineSide) => {
                          const number =
                            lineSide === "before"
                              ? line.beforeLine
                              : line.afterLine;
                          return (
                            <td key={lineSide}>
                              {canDiscuss && number !== null ? (
                                <Button
                                  size="xs"
                                  view="flat"
                                  disabled={adding}
                                  selected={
                                    side === lineSide &&
                                    Number(start) <= number &&
                                    number <= Number(end)
                                  }
                                  aria-label={`${lineSide === "before" ? translate(locale, "Before") : translate(locale, "After")} ${translate(locale, "line")} ${number}`}
                                  onClick={(event) =>
                                    selectLine(lineSide, number, event.shiftKey)
                                  }
                                >
                                  {number}
                                </Button>
                              ) : (
                                number
                              )}
                            </td>
                          );
                        })}
                        <td
                          aria-label={
                            line.kind === "add"
                              ? translate(locale, "Added")
                              : line.kind === "remove"
                                ? translate(locale, "Removed")
                                : translate(locale, "Context")
                          }
                        >
                          {line.kind === "add"
                            ? "+"
                            : line.kind === "remove"
                              ? "−"
                              : " "}
                        </td>
                        <td>
                          <code>{line.text}</code>
                          {line.kind !== "context" && (
                            <span className="run-diff-eol">
                              {" "}
                              {line.eol === "none"
                                ? translate(locale, "no newline")
                                : line.eol.toUpperCase()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </>
      )}
      {change.content_available && (
        <Button
          size="s"
          view="flat"
          href={api.url(`/runs/${runId}/changes/${change.id}/content`)}
        >
          {translate(locale, "Download saved revisions (JSON)")}
        </Button>
      )}
    </Flex>
  );
}
