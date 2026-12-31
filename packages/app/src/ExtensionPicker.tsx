import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { extensionHelp } from "./extension-help-locales.ts";
import { FieldHelp } from "@runoza/ui";
import {
  ExtensionDetails,
  extensionExample,
  extensionUnavailable,
} from "./ExtensionDetails.tsx";
import { useLayoutEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Dialog,
  Flex,
  Label,
  Switch,
  Text,
} from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import type { ExtensionEntry } from "./SkillCommands.tsx";
/** Shows availability and bindings, never a per-request version picker. */
export function ExtensionPicker({
  api,
  locale,
  projectId,
  conversationId,
  disabled,
  workspace,
  selection,
  onTry,
}: {
  api: IdentityClient;
  locale: Language;
  projectId: string;
  conversationId: string | null;
  disabled?: boolean;
  workspace: boolean;
  onTry?: (item: ExtensionEntry, example: string) => void;
  selection?: { kind: "skill" | "mcp" | null; onClose: () => void };
}) {
  const h = extensionHelp(locale);
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b));
  const [standaloneOpen, setStandaloneOpen] = useState(false),
    [error, setError] = useState(""),
    [pending, setPending] = useState<string | null>(null);
  const kind = selection?.kind;
  const open = selection ? Boolean(kind) : standaloneOpen;
  function setOpen(value: boolean) {
    setError("");
    if (selection) {
      if (!value) selection.onClose();
    } else setStandaloneOpen(value);
  }
  const epoch = useRef(0);
  useLayoutEffect(() => {
    epoch.current++;
    setPending(null);
    setError("");
    return () => {
      epoch.current++;
    };
  }, [api, conversationId, projectId, open, workspace, disabled, kind]);
  const client = useQueryClient();
  const catalog = useQuery({
    queryKey: ["extensions", "catalog", conversationId, projectId],
    queryFn: ({ signal }) =>
      api.request<{ extensions: ExtensionEntry[] }>(
        "/extensions/catalog" +
          (conversationId
            ? "?conversationId=" + conversationId
            : projectId
              ? "?projectId=" + projectId
              : ""),
        "GET",
        undefined,
        { signal },
      ),
    enabled: open,
    staleTime: 0,
  });
  const items = (catalog.data?.extensions ?? []).filter(
    (item) => !kind || item.kind === kind,
  );
  async function pin(item: ExtensionEntry, pinned: boolean) {
    setPending(item.id);
    setError("");
    try {
      await api.request("/extensions/bindings", "PUT", {
        kind: item.kind,
        resourceId: item.id,
        scope: conversationId ? "conversation" : "user",
        ...(conversationId
          ? { scopeId: conversationId }
          : projectId
            ? { contextProjectId: projectId }
            : {}),
        enabled: item.enabled,
        pinned,
        ...(item.kind === "skill" && pinned
          ? { versionId: item.versionId }
          : {}),
      });
      await client.invalidateQueries({ queryKey: ["extensions"] });
    } catch {
      setError(translate(locale, "Could not save pin."));
    } finally {
      setPending(null);
    }
  }
  return (
    <>
      {!selection && (
        <Button
          view="flat"
          size="s"
          disabled={disabled}
          onClick={() => setOpen(true)}
        >
          {translate(locale, "Extensions")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen} maxWidth="m" fullWidth>
        <Dialog.Header
          caption={
            kind === "skill"
              ? translate(locale, "Skills")
              : kind === "mcp"
                ? translate(locale, "MCP connections")
                : translate(locale, "Available to the agent")
          }
        />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text color="secondary">
              {!selection
                ? translate(
                    locale,
                    "Choose a chat in Place first. Pins save immediately for you in that chat, or in your personal preferences for a new chat. Discarding task edits keeps the pins. Manual-only skills and MCP forms are unavailable in tasks.",
                  )
                : kind === "mcp"
                  ? translate(
                      locale,
                      "Enabled connections are available on demand. Pinning preloads tools without granting new permissions.",
                    )
                  : translate(
                      locale,
                      "Invoke a skill with / or let the agent find it. Pinning shows the agent its name and description up front. Execution permissions stay the same.",
                    )}
            </Text>
            {(error || catalog.isError) && (
              <Alert
                theme="danger"
                message={error || translate(locale, "Could not load catalog.")}
              />
            )}
            {catalog.isPending ? (
              <Text>{translate(locale, "Loading…")}</Text>
            ) : catalog.isError ? null : !items.length ? (
              <Text color="secondary">
                {kind === "skill"
                  ? translate(
                      locale,
                      "No skills in this conversation. Add them in Extensions.",
                    )
                  : kind === "mcp"
                    ? translate(
                        locale,
                        "No MCP connections in this conversation. Add them in Extensions.",
                      )
                    : translate(
                        locale,
                        "Add skills or connections in Extensions.",
                      )}
              </Text>
            ) : (
              items.map((entry) => {
                const item =
                  !selection &&
                  entry.kind === "skill" &&
                  entry.manifest?.manualOnly === true
                    ? { ...entry, available: false, reason: "manual_in_chat" }
                    : entry;
                const unavailable = extensionUnavailable(item, workspace);
                return (
                  <Box key={item.kind + item.id} paddingBlock="spacing-2">
                    <Flex
                      alignItems="center"
                      justifyContent="space-between"
                      gap="spacing-3"
                    >
                      <Flex direction="column" gap="spacing-1" minWidth="0">
                        <Flex gap="spacing-2" alignItems="center">
                          <Text>{item.name}</Text>
                          <Label
                            size="s"
                            theme={unavailable ? "unknown" : "success"}
                          >
                            {unavailable
                              ? s(
                                  ruCopy.ExtensionPicker.Unavailable,
                                  "Unavailable",
                                )
                              : item.pinned
                                ? translate(locale, "Pinned")
                                : translate(locale, "On demand")}
                          </Label>
                        </Flex>
                        <Text variant="caption-2" color="secondary">
                          {item.description || item.transport}
                        </Text>
                      </Flex>
                      <Flex alignItems="center" gap="spacing-2">
                        <Switch
                          checked={item.pinned}
                          disabled={
                            unavailable ||
                            pending === item.id ||
                            item.manifest?.manualOnly === true ||
                            (item.kind === "mcp" &&
                              !item.pinned &&
                              !item.cachedToolCount)
                          }
                          onUpdate={(value) => void pin(item, value)}
                          content={translate(locale, "Pin")}
                          aria-label={translate(locale, "Pin ") + item.name}
                        />
                        <FieldHelp
                          label={translate(locale, "Pin ") + item.name}
                          help={[
                            h(item.kind === "mcp" ? "pinMcp" : "pinSkill"),
                            conversationId
                              ? translate(
                                  locale,
                                  "This saves your preference for this chat.",
                                )
                              : translate(
                                  locale,
                                  "This saves your account preference.",
                                ),
                          ].join(" ")}
                        />
                      </Flex>
                    </Flex>
                    <Flex
                      direction="column"
                      gap="spacing-2"
                      paddingBlockStart="spacing-2"
                    >
                      <ExtensionDetails
                        item={item}
                        locale={locale}
                        workspace={workspace}
                      />
                      {onTry && (
                        <Button
                          size="s"
                          view="outlined"
                          disabled={
                            disabled ||
                            unavailable ||
                            pending !== null ||
                            (item.kind === "skill" &&
                              (!item.versionId ||
                                item.manifest?.userInvocable === false))
                          }
                          loading={pending === "try:" + item.id}
                          aria-label={translate(locale, "Try ") + item.name}
                          onClick={async () => {
                            const requestEpoch = epoch.current;
                            setPending("try:" + item.id);
                            setError("");
                            try {
                              // Recheck the scope before adding a reference; this never executes a run.
                              const latest = await catalog.refetch();
                              if (requestEpoch !== epoch.current) return;
                              if (latest.error) throw latest.error;
                              const current = latest.data?.extensions.find(
                                (x) => x.id === item.id && x.kind === item.kind,
                              );
                              if (
                                !current ||
                                extensionUnavailable(current, workspace) ||
                                (current.kind === "skill" &&
                                  (!current.versionId ||
                                    current.manifest?.userInvocable === false))
                              ) {
                                setError(
                                  translate(
                                    locale,
                                    "Extension is no longer available in this context.",
                                  ),
                                );
                                return;
                              }
                              onTry(current, extensionExample(current, locale));
                              setOpen(false);
                            } catch {
                              if (requestEpoch !== epoch.current) return;
                              setError(
                                translate(
                                  locale,
                                  "Could not check extension availability.",
                                ),
                              );
                            } finally {
                              if (requestEpoch === epoch.current)
                                setPending(null);
                            }
                          }}
                        >
                          {translate(locale, "Try")}
                        </Button>
                      )}
                    </Flex>
                  </Box>
                );
              })
            )}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Done")}
          onClickButtonCancel={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
