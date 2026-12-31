import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { extensionHelp } from "./extension-help-locales.ts";
import { FieldHelp, FieldLabel } from "@runoza/ui";
import { ExtensionDetails } from "./ExtensionDetails.tsx";
import { ExtensionImport } from "./ExtensionImport.tsx";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Flex,
  Label,
  Switch,
  Select,
  Tab,
  TabList,
  TabProvider,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import type { ProjectView } from "@runoza/contracts";
import type { IdentityClient } from "@runoza/api-client";
import type { ExtensionEntry } from "./SkillCommands.tsx";
export function ExtensionsCatalog({
  api,
  locale,
  admin = false,
  projects = [],
}: {
  api: IdentityClient;
  locale: Language;
  admin?: boolean;
  projects?: ProjectView[];
}) {
  const h = extensionHelp(locale);
  const ru = locale === "ru",
    s = (a: string, b: string) => (ru ? a : translate(locale, b));
  const [tab, setTab] = useState("catalog"),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState("");
  const [scope, setScope] = useState("user"),
    [project, setProject] = useState("");
  const projectView = projects.find((p) => p.id === project);
  const canEdit =
    scope === "project"
      ? Boolean(projectView && projectView.role !== "viewer")
      : scope !== "organization" || admin;
  const client = useQueryClient();
  const catalog = useQuery({
    queryKey: ["extensions", "catalog", null, project],
    queryFn: ({ signal }) =>
      api.request<{ extensions: ExtensionEntry[] }>(
        "/extensions/catalog" + (project ? "?projectId=" + project : ""),
        "GET",
        undefined,
        { signal },
      ),
    refetchOnWindowFocus: true,
  });
  async function update(
    item: ExtensionEntry,
    enabled: boolean,
    pinned = item.pinned,
  ) {
    setBusy(item.id);
    setError("");
    try {
      await api.request("/extensions/bindings", "PUT", {
        kind: item.kind,
        resourceId: item.id,
        scope,
        ...(scope === "project"
          ? { scopeId: project }
          : scope === "user" && project
            ? { contextProjectId: project }
            : {}),
        enabled,
        pinned,
        ...(pinned && item.kind === "skill"
          ? { versionId: item.versionId }
          : {}),
      });
      await client.invalidateQueries({ queryKey: ["extensions"] });
    } catch {
      setError(translate(locale, "Could not save extension settings."));
    } finally {
      setBusy(null);
    }
  }
  const items = (catalog.data?.extensions ?? []).filter(
    (x) =>
      (tab !== "installed" || x.enabled) &&
      (x.name + " " + x.description)
        .toLocaleLowerCase()
        .includes(query.toLocaleLowerCase()),
  );
  return (
    <Flex direction="column" gap="spacing-4">
      <TabProvider value={tab} onUpdate={setTab}>
        <TabList>
          <Tab value="catalog">{translate(locale, "Catalog")}</Tab>
          <Tab value="installed">{translate(locale, "Enabled")}</Tab>
          <Tab value="sources">{translate(locale, "Local sources")}</Tab>
        </TabList>
      </TabProvider>
      {error && (
        <Alert theme="danger" message={error} onClose={() => setError("")} />
      )}
      {tab === "sources" ? (
        <>
          <ExtensionImport api={api} locale={locale} local />
          <Card view="outlined" padding="spacing-4">
            <Flex direction="column" gap="spacing-3">
              <Text variant="subheader-2">SKILL.md</Text>
              <Text>
                {translate(
                  locale,
                  "Install a package using the local CLI. Sign-in and import use your server and normal access controls; reading files never executes them.",
                )}
              </Text>
              <pre className="skill-preview">
                npm run runoza -- auth login --server{" "}
                {new URL(api.url("/status")).origin}
                {"\n"}npm run runoza -- skill add ./my-skill --scope user
              </pre>
              <Text color="secondary">
                {translate(
                  locale,
                  "User directory: <configDir>/skills. Project directory: .agents/skills. Third-party directories require explicit import.",
                )}
              </Text>
            </Flex>
          </Card>
        </>
      ) : (
        <>
          <ExtensionImport api={api} locale={locale} />
          <Flex gap="spacing-3" wrap="wrap" alignItems="center">
            <Flex direction="column" gap="spacing-2" minWidth="0">
              <FieldLabel
                label={translate(locale, "Catalog project")}
                help={h("catalogProject")}
              />
              <Select
                aria-label={translate(locale, "Catalog project")}
                value={[project]}
                onUpdate={(values) => {
                  setProject(values[0] ?? "");
                  setScope("user");
                }}
                options={[
                  { value: "", content: translate(locale, "No project") },
                  ...projects.map((p) => ({ value: p.id, content: p.name })),
                ]}
              />
            </Flex>
            <Flex direction="column" gap="spacing-2" minWidth="0">
              <FieldLabel
                label={translate(locale, "Settings scope")}
                help={h("catalogScope")}
              />
              <Select
                aria-label={translate(locale, "Settings scope")}
                value={[scope]}
                onUpdate={(values) => setScope(values[0] ?? "user")}
                options={[
                  { value: "user", content: translate(locale, "For me") },
                  ...(project
                    ? [
                        {
                          value: "project",
                          content: translate(locale, "For the project"),
                          disabled: projectView?.role === "viewer",
                        },
                      ]
                    : []),
                  ...(admin
                    ? [
                        {
                          value: "organization",
                          content: translate(locale, "For the organization"),
                        },
                      ]
                    : []),
                ]}
              />
            </Flex>
          </Flex>
          <Text variant="caption-2" color="secondary">
            {translate(
              locale,
              "Showing your effective availability. Personal preferences override project preferences. Organization restrictions always apply.",
            )}
          </Text>
          <Flex alignItems="center" gap="spacing-2">
            <TextInput
              value={query}
              onUpdate={setQuery}
              hasClear
              placeholder={translate(locale, "Search skills and tools…")}
              controlProps={{
                "aria-label": translate(locale, "Search catalog"),
              }}
            />
            <FieldHelp
              label={translate(locale, "Search catalog")}
              help={h("catalogSearch")}
            />
          </Flex>
          {catalog.isPending ? (
            <Text>{translate(locale, "Loading…")}</Text>
          ) : catalog.isError ? (
            <Alert
              theme="danger"
              message={translate(locale, "Catalog unavailable.")}
              actions={
                <Button onClick={() => void catalog.refetch()}>
                  {translate(locale, "Retry")}
                </Button>
              }
            />
          ) : !items.length ? (
            <Text color="secondary">
              {translate(
                locale,
                "No extensions here yet. Create a skill or connect MCP.",
              )}
            </Text>
          ) : (
            items.map((x) => (
              <Card key={x.kind + x.id} view="outlined" padding="spacing-4">
                <Flex direction="column" gap="spacing-3">
                  <Flex
                    justifyContent="space-between"
                    gap="spacing-3"
                    alignItems="center"
                  >
                    <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                      <Text variant="subheader-2">{x.name}</Text>
                      <Label size="s">
                        {x.kind === "skill"
                          ? "Skill · v" + x.version
                          : "MCP · " + x.transport}
                      </Label>
                      <Label size="s" theme="unknown">
                        {x.source === "personal"
                          ? s(ruCopy.ExtensionsCatalog.Personal, "Personal")
                          : x.source === "project"
                            ? translate(locale, "Project")
                            : translate(locale, "Organization")}
                      </Label>
                    </Flex>
                    <Flex alignItems="center" gap="spacing-2">
                      <Switch
                        checked={x.enabled}
                        disabled={
                          !canEdit ||
                          (scope === "organization" &&
                            x.source !== "organization") ||
                          (scope === "project" && x.source === "personal") ||
                          (!x.available &&
                            !x.enabled &&
                            scope !== "organization") ||
                          busy === x.id
                        }
                        onUpdate={(value) => void update(x, value)}
                        aria-label={translate(locale, "Enable ") + x.name}
                      />
                      <FieldHelp
                        label={translate(locale, "Enable ") + x.name}
                        help={h("enable")}
                      />
                    </Flex>
                  </Flex>
                  {x.description && (
                    <Text color="secondary">{x.description}</Text>
                  )}
                  <ExtensionDetails item={x} locale={locale} />
                  {x.enabled && x.available && (
                    <Flex gap="spacing-3" alignItems="center">
                      <Button
                        view={x.pinned ? "outlined" : "flat"}
                        size="s"
                        loading={busy === x.id}
                        disabled={
                          !canEdit ||
                          (scope === "organization" &&
                            x.source !== "organization") ||
                          (scope === "project" && x.source === "personal") ||
                          x.manifest?.manualOnly === true ||
                          (x.kind === "mcp" && !x.pinned && !x.cachedToolCount)
                        }
                        onClick={() => void update(x, true, !x.pinned)}
                      >
                        {x.pinned
                          ? translate(locale, "Unpin")
                          : translate(locale, "Pin")}
                      </Button>
                      <FieldHelp
                        label={translate(locale, "Pin ") + x.name}
                        help={h(x.kind === "mcp" ? "pinMcp" : "pinSkill")}
                      />
                      <Text variant="caption-2" color="secondary">
                        {x.manifest?.userInvocable === false
                          ? x.manifest.manualOnly
                            ? translate(
                                locale,
                                "Invocation disabled in SKILL.md",
                              )
                            : translate(
                                locale,
                                "Available through agent discovery",
                              )
                          : x.manifest?.manualOnly
                            ? translate(locale, "Manual invocation with / only")
                            : x.kind === "mcp"
                              ? x.pinned
                                ? translate(locale, "Schemas are preloaded")
                                : translate(
                                    locale,
                                    "Schemas are available on demand",
                                  )
                              : x.pinned
                                ? translate(
                                    locale,
                                    "Name and description are included in context",
                                  )
                                : translate(
                                    locale,
                                    "Available through / and agent discovery",
                                  )}
                      </Text>
                    </Flex>
                  )}
                  {x.kind === "mcp" && (
                    <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                      <Text variant="caption-2" color="secondary">
                        {x.allowedToolCount ?? 0} {translate(locale, "allowed")}{" "}
                        · {x.cachedToolCount ?? 0}{" "}
                        {translate(locale, "schemas in your cache")}
                      </Text>
                      {x.transport === "http" && (
                        <Button
                          size="s"
                          view="flat"
                          loading={busy === x.id}
                          onClick={() => {
                            setBusy(x.id);
                            setError("");
                            void api
                              .request("/mcp/" + x.id + "/discover", "POST")
                              .then(() =>
                                client.invalidateQueries({
                                  queryKey: ["extensions"],
                                }),
                              )
                              .catch(() =>
                                setError(
                                  translate(
                                    locale,
                                    "Could not load tools. Check the connection and your credentials.",
                                  ),
                                ),
                              )
                              .finally(() => setBusy(null));
                          }}
                        >
                          {translate(locale, "Refresh tools")}
                        </Button>
                      )}
                    </Flex>
                  )}
                  {x.kind === "skill" && x.instructionChars != null && (
                    <Text variant="caption-2" color="secondary">
                      ≈{" "}
                      {Math.ceil(x.instructionChars / 4).toLocaleString(locale)}{" "}
                      {translate(locale, "instruction tokens")}
                      {typeof x.manifest?.license === "string"
                        ? " · " + x.manifest.license
                        : ""}
                    </Text>
                  )}
                  {Boolean(x.manifest?.unsupported?.length) && (
                    <Text variant="caption-2" color="secondary">
                      {translate(locale, "Non-executable fields: ") +
                        x.manifest!.unsupported!.join(", ")}
                    </Text>
                  )}
                </Flex>
              </Card>
            ))
          )}
        </>
      )}
    </Flex>
  );
}
