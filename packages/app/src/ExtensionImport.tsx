import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { extensionHelp } from "./extension-help-locales.ts";
import { FieldHelp, FieldLabel } from "@runoza/ui";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Dialog,
  Flex,
  Label,
  Select,
  Text,
  useFileInput,
} from "@gravity-ui/uikit";
import {
  readPackage,
  importPackage,
  inspectSkill,
  type FileData,
} from "./skill-upload.ts";
import { type ProjectView } from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
import type { ExtensionEntry } from "./SkillCommands.tsx";
type LocalCatalog = Awaited<
  ReturnType<NonNullable<Window["runozaDesktop"]>["localExtensions"]>
>;
export function ExtensionImport({
  api,
  locale,
  local = false,
}: {
  api: IdentityClient;
  locale: Language;
  local?: boolean;
}) {
  const h = extensionHelp(locale);
  const client = useQueryClient();
  const [files, setFiles] = useState<FileData[] | null>(null),
    [source, setSource] = useState("upload"),
    [projectId, setProjectId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [mcp, setMcp] = useState<LocalCatalog["mcp"][number] | null>(null);
  const native = window.runozaDesktop;
  const sources = useQuery({
    queryKey: ["extensions", "local-sources"],
    queryFn: () => native!.localExtensions(),
    enabled: local && Boolean(native?.localExtensions),
    refetchInterval: local ? 10000 : false,
    refetchOnWindowFocus: true,
  });
  const projects = useQuery({
    queryKey: ["extensions", "import-projects"],
    queryFn: () => api.request<{ projects: ProjectView[] }>("/projects"),
    enabled: Boolean(files || mcp),
  });
  async function prepare(input: File[]) {
    setError("");
    try {
      const result = await readPackage(input);
      inspectSkill(result);
      setSource("upload");
      setProjectId("");
      setFiles(result);
    } catch {
      setError(
        translate(
          locale,
          "Check the header and instructions in the single SKILL.md. Keep all files inside the skill folder. Up to 128 files and 20 MiB total.",
        ),
      );
    }
  }
  const zip = useFileInput({ onUpdate: (files) => void prepare(files) }),
    folder = useFileInput({ onUpdate: (files) => void prepare(files) });
  async function importFiles() {
    if (!files) return;
    setBusy(true);
    setError("");
    try {
      const catalog = await api.request<{ extensions: ExtensionEntry[] }>(
        "/extensions/catalog" + (projectId ? "?projectId=" + projectId : ""),
      );
      const previous = catalog.extensions.find(
        (x) =>
          x.kind === "skill" &&
          x.owned &&
          x.manifest?.source === source &&
          source !== "upload",
      );
      const imported = await importPackage(api, files, {
        visibility: projectId ? "project" : "personal",
        ...(projectId ? { projectId } : {}),
        ...(previous ? { skillId: previous.id } : {}),
        source,
      });
      await api.request("/extensions/bindings", "PUT", {
        kind: "skill",
        resourceId: imported.id,
        scope: projectId ? "project" : "user",
        ...(projectId ? { scopeId: projectId } : {}),
        enabled: true,
        pinned: false,
      });
      setFiles(null);
      await client.invalidateQueries({ queryKey: ["extensions"] });
    } catch {
      setError(
        translate(
          locale,
          "Import incomplete. Check SKILL.md, permissions and storage.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function readLocal(id: string) {
    setError("");
    try {
      const read = await native!.readLocalSkill(id);
      setFiles(
        read.map((f) => ({
          path: f.path,
          bytes: Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0)),
        })),
      );
      setSource("local:" + id);
      setProjectId("");
    } catch {
      setError(translate(locale, "Could not read source. Refresh the list."));
    }
  }
  async function importMcp() {
    if (!mcp) return;
    setBusy(true);
    setError("");
    try {
      const device = await native!.status();
      if (mcp.transport === "stdio" && !device.deviceId) throw Error("device");
      await api.request("/mcp/install", "POST", {
        name: mcp.name,
        transport: mcp.transport,
        ...(mcp.transport === "stdio"
          ? { command: mcp.command, deviceId: device.deviceId }
          : { endpoint: mcp.endpoint }),
        allowedTools: mcp.allowedTools,
        enabled: mcp.enabled,
        cwd: mcp.cwd,
        envRefs: mcp.envRefs,
        visibility: projectId ? "project" : "personal",
        ...(projectId ? { projectId } : {}),
        source: mcp.id,
      });
      setMcp(null);
      await client.invalidateQueries({ queryKey: ["extensions"] });
    } catch {
      setError(
        translate(
          locale,
          "Could not connect MCP. Check configuration and device sign-in.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const scope = (
    <Flex direction="column" gap="spacing-2" minWidth="0">
      <FieldLabel
        label={translate(locale, "Installation scope")}
        help={h("importScope")}
      />
      <Select
        aria-label={translate(locale, "Installation scope")}
        value={[projectId]}
        onUpdate={(v) => setProjectId(v[0] ?? "")}
        disabled={busy}
        options={[
          { value: "", content: translate(locale, "Personal") },
          ...(projects.data?.projects ?? [])
            .filter((p) => p.role !== "viewer")
            .map((p) => ({ value: p.id, content: p.name })),
        ]}
      />
    </Flex>
  );
  return (
    <Flex direction="column" gap="spacing-3">
      {error && (
        <Alert theme="danger" message={error} onClose={() => setError("")} />
      )}
      {!local ? (
        <Flex gap="spacing-2" wrap="wrap" alignItems="center">
          <input {...zip.controlProps} accept=".zip" />
          <Button {...zip.triggerProps}>
            {translate(locale, "Import ZIP")}
          </Button>
          <input
            {...folder.controlProps}
            multiple
            ref={(node) => {
              const original = folder.controlProps.ref;
              if (typeof original === "function") original(node);
              else if (original) original.current = node;
              if (node) node.setAttribute("webkitdirectory", "");
            }}
          />
          <Button {...folder.triggerProps}>
            {translate(locale, "Import folder")}
          </Button>
          <FieldHelp
            label={translate(locale, "Import package")}
            help={h("upload")}
          />
        </Flex>
      ) : !native?.localExtensions ? (
        <Text color="secondary">
          {translate(
            locale,
            "Open the updated desktop client to read local sources. On the web, import a folder or ZIP.",
          )}
        </Text>
      ) : (
        <>
          <Flex justifyContent="space-between" gap="spacing-2">
            <Text color="secondary">
              {translate(
                locale,
                "Only your configuration directory and selected workspace folders. Reading never starts scripts or MCP.",
              )}
            </Text>
            <Button
              loading={sources.isFetching}
              onClick={() => void sources.refetch()}
            >
              {translate(locale, "Refresh")}
            </Button>
          </Flex>
          {sources.isError && (
            <Alert
              theme="danger"
              message={translate(locale, "Sources unavailable.")}
            />
          )}
          {sources.data?.skills.map((skill) => (
            <Flex
              key={skill.id}
              alignItems="center"
              justifyContent="space-between"
              gap="spacing-3"
            >
              <Flex direction="column" gap="spacing-1">
                <Text>{skill.name}</Text>
                <Text variant="caption-2" color="secondary">
                  {skill.path} · {skill.fileCount} {translate(locale, "files")}
                </Text>
              </Flex>
              <Button onClick={() => void readLocal(skill.id)}>
                {translate(locale, "Import / update")}
              </Button>
            </Flex>
          ))}
          {sources.data?.mcp.map((entry) => (
            <Flex
              key={entry.id}
              alignItems="center"
              justifyContent="space-between"
              gap="spacing-3"
            >
              <Flex direction="column" gap="spacing-1">
                <Text>{entry.name} · MCP</Text>
                <Text variant="caption-2" color="secondary">
                  {entry.source} · {entry.transport}
                </Text>
              </Flex>
              <Button
                onClick={() => {
                  setMcp(entry);
                  setProjectId("");
                }}
              >
                {translate(locale, "Connect")}
              </Button>
            </Flex>
          ))}
          {sources.data?.errors.map((e) => (
            <Alert
              key={e.source}
              theme="warning"
              message={e.source + ": " + e.code}
            />
          ))}
          {sources.data &&
            !sources.data.skills.length &&
            !sources.data.mcp.length && (
              <Text color="secondary">
                {translate(
                  locale,
                  "No sources yet. Add SKILL.md packages or mcp_servers to config.toml.",
                )}
              </Text>
            )}
        </>
      )}
      <Dialog
        open={Boolean(files)}
        onOpenChange={(open) => {
          if (!open && !busy) setFiles(null);
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header caption={translate(locale, "Import skill package")} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text color="secondary">
              {translate(
                locale,
                "Instructions and resources are stored on your server. Scripts remain files; executing them requires workspace approval.",
              )}
            </Text>
            {scope}
            <Text variant="caption-2">
              {files?.length} {translate(locale, "files")} ·{" "}
              {Math.ceil(
                (files?.reduce((n, f) => n + f.bytes.length, 0) ?? 0) / 1024,
              )}{" "}
              KiB
            </Text>
            <pre className="skill-preview">
              {files?.map((f) => f.path).join("\n")}
            </pre>
            {error && <Alert theme="danger" message={error} />}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Cancel")}
          onClickButtonCancel={() => {
            if (!busy) setFiles(null);
          }}
          textButtonApply={translate(locale, "Import and enable")}
          onClickButtonApply={() => void importFiles()}
          propsButtonApply={{ loading: busy, disabled: !files }}
          propsButtonCancel={{ disabled: busy }}
        />
      </Dialog>
      <Dialog
        open={Boolean(mcp)}
        onOpenChange={(open) => {
          if (!open && !busy) setMcp(null);
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header caption={mcp?.name} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            {scope}
            <Text>
              {mcp?.transport === "stdio"
                ? translate(
                    locale,
                    "Registration does not start the program. Calls need a workspace on this device. The server receives environment variable names. Their values stay on this computer.",
                  )
                : translate(
                    locale,
                    "The Runóza server connects to this address without a device binding. If needed, add your personal key or connect OAuth on the MCP tab.",
                  )}
            </Text>
            <Text color="secondary">
              {translate(
                locale,
                "Registering again in the same scope updates the settings. Changing the endpoint or command removes credentials and OAuth links for everyone using the connection.",
              )}
            </Text>
            <pre className="skill-preview">
              {JSON.stringify(
                {
                  transport: mcp?.transport,
                  command: mcp?.command,
                  endpoint: mcp?.endpoint,
                  enabled: mcp?.enabled,
                  allowedTools: mcp?.allowedTools,
                  cwd: mcp?.cwd,
                  envRefs: mcp?.envRefs,
                },
                null,
                2,
              )}
            </pre>
            {error && <Alert theme="danger" message={error} />}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={translate(locale, "Cancel")}
          onClickButtonCancel={() => {
            if (!busy) setMcp(null);
          }}
          textButtonApply={translate(locale, "Connect")}
          onClickButtonApply={() => void importMcp()}
          propsButtonApply={{ loading: busy }}
          propsButtonCancel={{ disabled: busy }}
        />
      </Dialog>
    </Flex>
  );
}
