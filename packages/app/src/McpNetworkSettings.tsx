import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { extensionHelp } from "./extension-help-locales.ts";
import { useEffect, useState } from "react";
import { Alert, Button, Flex, Text, TextArea } from "@gravity-ui/uikit";
import { LoadingPanel, FieldHelp } from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import { useDirtyGuard } from "./NavigationGuard.tsx";
type Settings = { allowedOrigins: string[]; environmentOrigins: string[] };
export function McpNetworkSettings({
  api,
  locale,
}: {
  api: IdentityClient;
  locale: Language;
}) {
  const h = extensionHelp(locale);

  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [reload, setReload] = useState(0);
  const apply = (value: Settings) => {
    setSaved(value);
    setDraft(value.allowedOrigins.join("\n"));
  };
  useEffect(() => {
    let active = true;
    setError("");
    void api
      .request<Settings>("/admin/mcp-network")
      .then((value) => {
        if (active) apply(value);
      })
      .catch(() => {
        if (active) setError(translate(locale, "Could not load settings."));
      });
    return () => {
      active = false;
    };
  }, [api, reload]);
  const dirty = saved !== null && draft !== saved.allowedOrigins.join("\n");
  useDirtyGuard(dirty, () => setDraft(saved?.allowedOrigins.join("\n") ?? ""));
  const label = translate(locale, "Allowed internal MCP origins");
  return (
    <Flex direction="column" gap="spacing-4">
      <Flex alignItems="center" gap="spacing-2">
        <Text variant="subheader-2">{label}</Text>
        <FieldHelp label={label} help={h("origins")} />
      </Flex>
      <Text color="secondary">
        {translate(
          locale,
          "Allow HTTP or internal MCP connections. Enter one origin per line with scheme, host and port only. Omit paths and tokens. Changes take effect when saved.",
        )}
      </Text>
      {error && <Alert theme="danger" message={error} />}
      {!saved ? (
        error ? (
          <Button onClick={() => setReload((x) => x + 1)}>
            {translate(locale, "Retry")}
          </Button>
        ) : (
          <LoadingPanel label={translate(locale, "Loading settings")} />
        )
      ) : (
        <>
          <TextArea
            value={draft}
            onUpdate={(value) => {
              setDraft(value);
              setDone(false);
            }}
            disabled={busy}
            minRows={4}
            maxRows={10}
            placeholder="http://192.168.1.100:9584"
            controlProps={{ "aria-label": label }}
          />
          {saved.environmentOrigins.length > 0 && (
            <Text color="secondary">
              {translate(
                locale,
                "Also allowed by server configuration (read-only here): ",
              ) + saved.environmentOrigins.join(", ")}
            </Text>
          )}
          {done && (
            <Alert
              theme="success"
              message={translate(locale, "Settings saved.")}
            />
          )}
          <Flex gap="spacing-2" wrap="wrap">
            <Button
              view="action"
              loading={busy}
              disabled={!dirty}
              onClick={() => {
                setBusy(true);
                setError("");
                setDone(false);
                void api
                  .request<Settings>("/admin/mcp-network", "PUT", {
                    allowedOrigins: draft
                      .split("\n")
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                  .then((value) => {
                    apply(value);
                    setDone(true);
                  })
                  .catch((e: unknown) => {
                    setError(
                      e &&
                        typeof e === "object" &&
                        "code" in e &&
                        e.code === "MCP_INVALID_ORIGIN"
                        ? translate(
                            locale,
                            "Enter an origin such as http://192.168.1.100:9584 without paths, parameters or tokens. Metadata addresses and wildcards are not allowed.",
                          )
                        : translate(
                            locale,
                            "Could not save settings. Check permissions and connection.",
                          ),
                    );
                  })
                  .finally(() => setBusy(false));
              }}
            >
              {translate(locale, "Save")}
            </Button>
            <Button
              disabled={!dirty || busy}
              onClick={() => {
                setDraft(saved.allowedOrigins.join("\n"));
                setError("");
                setDone(false);
              }}
            >
              {translate(locale, "Reset changes")}
            </Button>
          </Flex>
        </>
      )}
    </Flex>
  );
}
