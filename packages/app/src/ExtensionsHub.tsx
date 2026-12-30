import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { extensionHelp } from "./extension-help.ts";
import { useQueryClient } from "@tanstack/react-query";
import { skillDiff } from "./skill-diff.ts";
import { SkillPublicationDialog } from "./SkillPublicationDialog.tsx";
import { SkillLibrary } from "./SkillLibrary.tsx";
import { ExtensionsCatalog } from "./ExtensionsCatalog.tsx";
import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  Flex,
  Label,
  Select,
  Tab,
  TabList,
  TabProvider,
  Text,
  TextArea,
  TextInput,
} from "@gravity-ui/uikit";
import { Field, FieldLabel, FieldHelp } from "@runoza/ui";
import type { IdentityClient } from "@runoza/api-client";
import type { ProjectView } from "@runoza/contracts";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";
export type HubSkill = {
  id: string;
  owner_id: string;
  name: string;
  description: string;
  visibility: string;
  project_id: string | null;
  versions: { id: string; version: number; content?: string }[];
};
export type HubMcp = {
  owner_id?: string;
  visibility?: string;
  id: string;
  name: string;
  transport: "http" | "stdio";
  endpoint: string;
  command: string[];
  allowed_tools: string[];
  enabled: boolean;
  hasSecret: boolean;
  hasOAuth?: boolean;
  project_id?: string | null;
};
const blankSkill = {
  id: "",
  name: "",
  description: "",
  visibility: "personal",
  projectId: "",
  content: "",
};
const blankMcp = {
  id: "",
  name: "",
  transport: "http" as "http" | "stdio",
  endpoint: "",
  command: "",
  tools: "",
  enabled: true,
  visibility: "personal",
  projectId: "",
};
export function ExtensionsHub({
  api,
  locale,
  userId,
  admin,
  publisher = admin,
}: {
  api: IdentityClient;
  locale: Language;
  userId: string;
  admin: boolean;
  publisher?: boolean;
}) {
  const h = extensionHelp(locale);
  const cache = useQueryClient();
  const ru = locale === "ru",
    s = (ruText: string, en: string) => (ru ? ruText : translate(locale, en)),
    guard = useNavigationGuard();
  const [replace, setReplace] = useState<HubSkill | null>(null);
  const [tab, setTab] = useState("library"),
    [query, setQuery] = useState(""),
    [skills, setSkills] = useState<HubSkill[]>([]),
    [connections, setConnections] = useState<HubMcp[]>([]),
    [projects, setProjects] = useState<ProjectView[]>([]),
    [skill, setSkill] = useState<typeof blankSkill | null>(null),
    [mcp, setMcp] = useState<typeof blankMcp | null>(null),
    [credential, setCredential] = useState<HubMcp | null>(null),
    [token, setToken] = useState(""),
    [baseline, setBaseline] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [view, setView] = useState<HubSkill | null>(null),
    [version, setVersion] = useState(""),
    [discovered, setDiscovered] = useState<string[]>([]),
    [versionContent, setVersionContent] = useState<string | null>(null),
    [versionManifest, setVersionManifest] = useState<Record<string, unknown>>(
      {},
    ),
    [oauthUrl, setOauthUrl] = useState<string | null>(null),
    [compare, setCompare] = useState(false),
    [previousContent, setPreviousContent] = useState<string | null>(null);
  useEffect(() => {
    if (!view || !version) return;
    const controller = new AbortController();
    setVersionContent(null);
    setVersionManifest({});
    setPreviousContent(null);
    const currentVersion =
      view.versions.find((v) => v.id === version)?.version ?? 0;
    const previous = view.versions
      .filter((v) => v.version < currentVersion)
      .sort((a, b) => b.version - a.version)[0];
    void Promise.all([
      api.request<{ content: string; manifest: Record<string, unknown> }>(
        "/skills/versions/" + version,
        "GET",
        undefined,
        { signal: controller.signal },
      ),
      compare && previous
        ? api.request<{ content: string }>(
            "/skills/versions/" + previous.id,
            "GET",
            undefined,
            { signal: controller.signal },
          )
        : Promise.resolve(null),
    ])
      .then(([value, old]) => {
        if (!controller.signal.aborted) {
          setVersionContent(value.content);
          setVersionManifest(value.manifest ?? {});
          setPreviousContent(old?.content ?? null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            s("Не удалось загрузить версию.", "Could not load version."),
          );
      });
    return () => controller.abort();
  }, [view?.id, version, compare]);

  const library = tab === "library" || tab === "sets";
  const draft = skill ?? mcp;
  useDirtyGuard(
    Boolean((draft && JSON.stringify(draft) !== baseline) || token),
    () => {
      setSkill(null);
      setMcp(null);
      setToken("");
      setCredential(null);
    },
  );
  const close = () =>
    guard.navigate(() => {
      setSkill(null);
      setMcp(null);
      setCredential(null);
      setToken("");
      setError("");
    });
  async function load() {
    const [a, b, c] = await Promise.all([
      api.request<{ skills: HubSkill[] }>("/skills"),
      api.request<{ connections: HubMcp[] }>("/mcp"),
      api.request<{ projects: ProjectView[] }>("/projects"),
    ]);
    setSkills(a.skills);
    setConnections(b.connections);
    setProjects(c.projects);
  }
  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      await cache.invalidateQueries({ queryKey: ["extensions"] });
    } catch (error) {
      setError(
        error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "MCP_URL_DENIED"
          ? s(
              "Адрес MCP запрещён. Попросите системного администратора разрешить его в Администрирование → MCP.",
              "MCP origin is blocked. Ask your system administrator to allow it in Administration → MCP.",
            )
          : s(
              "Не удалось выполнить действие. Проверьте поля, права и доступность подключения.",
              "Could not complete the action. Check the fields, permissions and connection.",
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!library) void act(async () => {});
  }, [tab]);
  function editSkill(d: typeof blankSkill) {
    setBaseline(JSON.stringify(d));
    setSkill(d);
    setError("");
  }
  function editMcp(d: typeof blankMcp) {
    setDiscovered([]);
    setBaseline(JSON.stringify(d));
    setMcp(d);
    setError("");
  }
  const err = error ? (
    <Alert theme="danger" message={error} onClose={() => setError("")} />
  ) : null;
  return (
    <Flex direction="column" gap="spacing-5">
      <Flex
        justifyContent="space-between"
        alignItems="center"
        wrap="wrap"
        gap="spacing-3"
      >
        <Flex direction="column" gap="spacing-2">
          <Text as="h1" variant="header-2">
            {s("Расширения", "Extensions")}
          </Text>
          <Text color="secondary">
            {s(
              "Общие инструкции и инструменты для ваших бесед.",
              "Shared instructions and tools for your conversations.",
            )}
          </Text>
        </Flex>
        {!library && (
          <Button
            view="action"
            disabled={busy}
            onClick={() =>
              tab !== "mcp"
                ? editSkill({ ...blankSkill })
                : editMcp({ ...blankMcp })
            }
          >
            {tab !== "mcp"
              ? s("Создать скилл", "Create skill")
              : s("Добавить MCP", "Add MCP")}
          </Button>
        )}
      </Flex>
      {replace && (
        <SkillPublicationDialog
          replace={replace}
          set={false}
          locale={locale}
          api={api}
          items={[]}
          onClose={() => setReplace(null)}
          onPublish={() => {
            setReplace(null);
            void act(async () => {});
          }}
        />
      )}
      <div className="skill-tabs">
        <TabProvider
          value={tab}
          onUpdate={(value) => guard.navigate(() => setTab(value))}
        >
          <TabList>
            <Tab value="library">{s("Навыки", "Skills")}</Tab>
            <Tab value="sets">{s("Наборы навыков", "Skill sets")}</Tab>
            <Tab value="catalog">{s("Настройки", "Manage")}</Tab>
            <Tab value="skills">{s("Версии", "Versions")}</Tab>
            <Tab value="mcp">MCP</Tab>
          </TabList>
        </TabProvider>
      </div>
      {!skill && !mcp && !credential && err}
      {tab !== "catalog" && !library && (
        <Flex alignItems="center" gap="spacing-2">
          <TextInput
            value={query}
            onUpdate={setQuery}
            hasClear
            placeholder={s("Поиск расширений…", "Search extensions…")}
            controlProps={{
              "aria-label": s("Поиск расширений", "Search extensions"),
            }}
          />
          <FieldHelp
            label={s("Поиск расширений", "Search extensions")}
            help={h(tab === "mcp" ? "searchMcp" : "searchSkills")}
          />
        </Flex>
      )}
      {library ? (
        <SkillLibrary
          key={tab}
          api={api}
          locale={locale}
          sets={tab === "sets"}
        />
      ) : tab === "catalog" ? (
        <ExtensionsCatalog
          api={api}
          locale={locale}
          admin={admin}
          projects={projects}
        />
      ) : tab === "skills" ? (
        <Flex direction="column" gap="spacing-3">
          {!skills.length && (
            <Text color="secondary">
              {s(
                "Создайте первый скилл: инструкции, которые можно повторно использовать и опубликовать для коллег.",
                "Create your first skill: reusable instructions you can share with colleagues.",
              )}
            </Text>
          )}
          {skills
            .filter((x) =>
              (x.name + " " + x.description)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((x) => (
              <Card key={x.id} view="outlined" type="container">
                <Box padding="spacing-4">
                  <Flex
                    justifyContent="space-between"
                    gap="spacing-4"
                    alignItems="center"
                    wrap="wrap"
                  >
                    <Flex direction="column" gap="spacing-2" minWidth="0">
                      <Flex gap="spacing-2" alignItems="center" wrap="wrap">
                        <Text variant="subheader-2">{x.name}</Text>
                        <Label size="s">v{x.versions[0]?.version}</Label>
                        <Label size="s" theme="unknown">
                          {x.visibility === "personal"
                            ? s("Личный", "Personal")
                            : x.visibility === "project"
                              ? s("Проект", "Project")
                              : s("Организация", "Organization")}
                        </Label>
                      </Flex>
                      <Text color="secondary">{x.description}</Text>
                    </Flex>
                    <Flex gap="spacing-2">
                      <Button
                        onClick={() => {
                          setView(x);
                          setVersion(x.versions[0]?.id ?? "");
                        }}
                      >
                        {s("Версии", "Versions")}
                      </Button>
                      {x.owner_id === userId && (
                        <Button
                          onClick={() =>
                            void act(async () => {
                              const latest = x.versions[0]?.id;
                              const body = latest
                                ? await api.request<{
                                    content: string;
                                    files?: unknown[];
                                  }>("/skills/versions/" + latest)
                                : { content: "" };
                              if ("files" in body && body.files?.length) {
                                setReplace(x);
                                return;
                              }
                              editSkill({
                                ...blankSkill,
                                id: x.id,
                                name: x.name,
                                content: body.content,
                              });
                            })
                          }
                        >
                          {s("Новая версия", "New version")}
                        </Button>
                      )}
                    </Flex>
                  </Flex>
                </Box>
              </Card>
            ))}
        </Flex>
      ) : (
        <Flex direction="column" gap="spacing-3">
          <Text color="secondary">
            {s(
              "Владелец или администратор выбирает разрешённые инструменты. Ключ доступа у каждого свой. Порядок подтверждения вызовов зависит от режима и правил доступа.",
              "The owner or an administrator chooses which tools to allow. Each user supplies their own credentials. Calls follow the current approval mode and access rules.",
            )}
          </Text>
          {!connections.length && (
            <Text>{s("Подключений пока нет.", "No connections yet.")}</Text>
          )}
          {connections
            .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
            .map((x) => (
              <Card key={x.id} type="container" view="outlined">
                <Box padding="spacing-4">
                  <Flex
                    gap="spacing-4"
                    justifyContent="space-between"
                    alignItems="center"
                    wrap="wrap"
                  >
                    <Flex direction="column" gap="spacing-2" minWidth="0">
                      <Flex alignItems="center" gap="spacing-2">
                        <Text variant="subheader-2">{x.name}</Text>
                        <Label
                          size="s"
                          theme={x.enabled ? "success" : "unknown"}
                        >
                          {x.enabled
                            ? s("Включено", "Enabled")
                            : s("Отключено", "Disabled")}
                        </Label>
                        <Label size="s">
                          {x.transport === "http" ? "HTTP" : "stdio"}
                        </Label>
                      </Flex>
                      <Text color="secondary">
                        {x.allowed_tools.length}{" "}
                        {s("разрешённых инструментов", "allowed tools")}
                      </Text>
                    </Flex>
                    <Flex gap="spacing-2" wrap="wrap">
                      {x.transport === "http" && (
                        <>
                          <Button
                            onClick={() =>
                              void act(async () => {
                                const result = await api.request<{
                                  url?: string;
                                  connected?: boolean;
                                }>("/mcp/" + x.id + "/oauth/start", "POST");
                                if (result.url) setOauthUrl(result.url);
                              })
                            }
                          >
                            {x.hasOAuth
                              ? s("Подключить OAuth заново", "Reconnect OAuth")
                              : s("Подключить OAuth", "Connect OAuth")}
                          </Button>
                          {x.hasOAuth && (
                            <Button
                              onClick={() =>
                                void act(async () => {
                                  await api.request(
                                    "/mcp/" + x.id + "/oauth",
                                    "DELETE",
                                  );
                                })
                              }
                            >
                              {s("Отключить OAuth", "Disconnect OAuth")}
                            </Button>
                          )}
                        </>
                      )}
                      {x.transport === "http" && (
                        <Button
                          onClick={() => {
                            setCredential(x);
                            setToken("");
                            setError("");
                          }}
                        >
                          {x.hasSecret
                            ? s("Изменить мой ключ", "Change my key")
                            : s("Мой ключ", "My key")}
                        </Button>
                      )}
                      {(publisher ||
                        (x.owner_id === userId &&
                          x.visibility !== "organization")) && (
                        <Button
                          onClick={() =>
                            editMcp({
                              id: x.id,
                              visibility: x.visibility ?? "organization",
                              projectId: x.project_id ?? "",
                              name: x.name,
                              transport: x.transport,
                              endpoint: x.endpoint,
                              command: x.command.join("\n"),
                              tools: x.allowed_tools.join("\n"),
                              enabled: x.enabled,
                            })
                          }
                        >
                          {s("Настроить", "Configure")}
                        </Button>
                      )}
                    </Flex>
                  </Flex>
                </Box>
              </Card>
            ))}
        </Flex>
      )}
      <Dialog
        open={Boolean(oauthUrl)}
        onOpenChange={(open) => {
          if (!open) setOauthUrl(null);
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header caption={s("Авторизация MCP", "MCP authorization")} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text>
              {s(
                "Продолжите авторизацию на сайте провайдера. После завершения вернитесь в Runóza. Токены сохраняются отдельно для вашей учётной записи.",
                "Continue on the provider website, then return to Runóza. Tokens are stored separately for your account.",
              )}
            </Text>
            {oauthUrl && (
              <Button
                href={oauthUrl}
                target="_blank"
                rel="noopener noreferrer"
                view="action"
              >
                {s("Открыть авторизацию", "Open authorization")}
              </Button>
            )}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={s("Готово", "Done")}
          onClickButtonCancel={() => {
            setOauthUrl(null);
            void act(load);
          }}
        />
      </Dialog>
      <Dialog
        open={Boolean(skill)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header
          caption={
            skill?.id
              ? s("Новая версия скилла", "New skill version")
              : s("Создать скилл", "Create skill")
          }
        />
        <Dialog.Body>
          {skill && (
            <Flex direction="column" gap="spacing-4">
              {err}
              {!skill.id && (
                <>
                  <Field
                    label={s("Название", "Name")}
                    help={h("name")}
                    value={skill.name}
                    maxLength={100}
                    onChange={(name) => setSkill({ ...skill, name })}
                  />
                  <Field
                    label={s("Описание", "Description")}
                    required={false}
                    help={h("skillDescription")}
                    value={skill.description}
                    maxLength={500}
                    onChange={(description) =>
                      setSkill({ ...skill, description })
                    }
                  />
                  <FieldLabel
                    label={s("Кому доступен", "Who can use it")}
                    help={h("visibility")}
                  />
                  <Select
                    aria-label={s("Кому доступен", "Who can use it")}
                    value={[skill.visibility]}
                    onUpdate={(v) => setSkill({ ...skill, visibility: v[0]! })}
                    options={[
                      {
                        value: "personal",
                        content: s("Только мне", "Only me"),
                      },
                      {
                        value: "project",
                        content: s("Участникам проекта", "Project members"),
                      },
                      {
                        value: "organization",
                        content: s("Всей организации", "Organization"),
                      },
                    ]}
                  />
                  {skill.visibility === "project" && (
                    <Flex direction="column" gap="spacing-2" minWidth="0">
                      <FieldLabel
                        label={s("Проект", "Project")}
                        help={h("project")}
                      />
                      <Select
                        aria-label={s("Проект", "Project")}
                        placeholder={s("Выберите проект", "Select a project")}
                        value={skill.projectId ? [skill.projectId] : []}
                        onUpdate={(v) =>
                          setSkill({ ...skill, projectId: v[0]! })
                        }
                        options={projects
                          .filter((p) => p.role !== "viewer")
                          .map((p) => ({ value: p.id, content: p.name }))}
                      />
                    </Flex>
                  )}
                </>
              )}
              {skill.id && (
                <Text color="secondary">
                  {s(
                    "Новая версия сохранит только текст инструкций. Файлы пакета и параметры SKILL.md не переносятся. Для обновления локального пакета выберите «Настройки → Локальные источники → Импорт / обновить».",
                    "This version saves the instruction text only. Package files and SKILL.md settings do not carry over. To update a local package, use Manage → Local sources → Import / update.",
                  )}
                </Text>
              )}
              <FieldLabel
                label={s("Инструкции", "Instructions")}
                help={h("instructions")}
              />
              <TextArea
                minRows={10}
                maxRows={18}
                value={skill.content}
                onUpdate={(content) => setSkill({ ...skill, content })}
                controlProps={{
                  "aria-label": s("Инструкции", "Instructions"),
                  maxLength: 32000,
                }}
              />
            </Flex>
          )}
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={s("Отмена", "Cancel")}
          textButtonApply={s("Опубликовать", "Publish")}
          onClickButtonCancel={close}
          loading={busy}
          propsButtonApply={{
            disabled:
              !skill?.name.trim() ||
              !skill.content.trim() ||
              (!skill.id && skill.visibility === "project" && !skill.projectId),
          }}
          onClickButtonApply={() =>
            void act(async () => {
              if (!skill) return;
              await api.request(
                skill.id ? "/skills/" + skill.id + "/versions" : "/skills",
                "POST",
                skill.id
                  ? { content: skill.content }
                  : {
                      name: skill.name,
                      description: skill.description,
                      visibility: skill.visibility,
                      ...(skill.visibility === "project"
                        ? { projectId: skill.projectId }
                        : {}),
                      content: skill.content,
                    },
              );
              setSkill(null);
            })
          }
        />
      </Dialog>
      <Dialog
        open={Boolean(view)}
        onOpenChange={(open) => {
          if (!open) setView(null);
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header caption={view?.name} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-4">
            {err}
            <Flex direction="column" gap="spacing-2" minWidth="0">
              <FieldLabel
                label={s("Версия скилла", "Skill version")}
                help={h("version")}
              />
              <Select
                aria-label={s("Версия скилла", "Skill version")}
                value={[version]}
                onUpdate={(v) => setVersion(v[0]!)}
                options={
                  view?.versions.map((v) => ({
                    value: v.id,
                    content: "v" + v.version,
                  })) ?? []
                }
              />
            </Flex>
            <Flex alignItems="center" gap="spacing-2">
              <Checkbox checked={compare} onUpdate={setCompare}>
                {s(
                  "Сравнить с предыдущей версией",
                  "Compare with previous version",
                )}
              </Checkbox>
              <FieldHelp
                label={s(
                  "Сравнить с предыдущей версией",
                  "Compare with previous version",
                )}
                help={h("compare")}
              />
            </Flex>
            <pre className="skill-preview">
              {compare && previousContent !== null && versionContent !== null
                ? skillDiff(previousContent, versionContent).map((line, i) => (
                    <Text
                      as="span"
                      key={i}
                      color={
                        line.kind === "added"
                          ? "positive"
                          : line.kind === "removed"
                            ? "danger"
                            : "primary"
                      }
                    >
                      {(line.kind === "added"
                        ? "+ "
                        : line.kind === "removed"
                          ? "− "
                          : "  ") +
                        line.text +
                        "\n"}
                    </Text>
                  ))
                : (versionContent ?? s("Загрузка…", "Loading…"))}
            </pre>
            <Button
              disabled={
                busy ||
                !view ||
                !version ||
                versionContent === null ||
                versionManifest.manualOnly === true
              }
              onClick={() =>
                void act(async () => {
                  if (!view) return;
                  await api.request("/extensions/bindings", "PUT", {
                    kind: "skill",
                    resourceId: view.id,
                    scope: "user",
                    ...(view.project_id
                      ? { contextProjectId: view.project_id }
                      : {}),
                    enabled: true,
                    pinned: true,
                    versionId: version,
                  });
                  setView(null);
                })
              }
            >
              {s("Закрепить эту версию для меня", "Pin this version for me")}
            </Button>
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={s("Закрыть", "Close")}
          onClickButtonCancel={() => setView(null)}
        />
      </Dialog>
      <Dialog
        open={Boolean(mcp)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        maxWidth="m"
        fullWidth
      >
        <Dialog.Header
          caption={
            mcp?.id
              ? s("Настройка MCP", "Configure MCP")
              : s("Добавить MCP", "Add MCP")
          }
        />
        <Dialog.Body>
          {mcp && (
            <Flex direction="column" gap="spacing-4">
              {err}
              {!mcp.id && (
                <>
                  <FieldLabel
                    label={s("Кому доступно", "Who can use it")}
                    help={h("mcpVisibility")}
                  />
                  <Select
                    aria-label={s("Область MCP", "MCP scope")}
                    value={[mcp.visibility]}
                    onUpdate={(v) =>
                      setMcp({
                        ...mcp,
                        visibility: v[0] ?? "personal",
                        projectId: "",
                      })
                    }
                    options={[
                      {
                        value: "personal",
                        content: s("Лично мне", "Personal"),
                      },
                      {
                        value: "project",
                        content: s("Участникам проекта", "Project members"),
                      },
                      ...(publisher
                        ? [
                            {
                              value: "organization",
                              content: s("Организации", "Organization"),
                            },
                          ]
                        : []),
                    ]}
                  />
                  {mcp.visibility === "project" && (
                    <Flex direction="column" gap="spacing-2" minWidth="0">
                      <FieldLabel
                        label={s("Проект для MCP", "MCP project")}
                        help={h("project")}
                      />
                      <Select
                        aria-label={s("Проект для MCP", "MCP project")}
                        value={mcp.projectId ? [mcp.projectId] : []}
                        onUpdate={(v) =>
                          setMcp({ ...mcp, projectId: v[0] ?? "" })
                        }
                        options={projects
                          .filter((p) => p.role !== "viewer")
                          .map((p) => ({ value: p.id, content: p.name }))}
                      />
                    </Flex>
                  )}
                </>
              )}

              <Field
                label={s("Название", "Name")}
                help={h("mcpName")}
                value={mcp.name}
                maxLength={100}
                onChange={(name) => setMcp({ ...mcp, name })}
              />
              <Flex direction="column" gap="spacing-2" minWidth="0">
                <FieldLabel
                  label={s("Транспорт", "Transport")}
                  help={h("transport")}
                />
                <Select
                  aria-label={s("Транспорт", "Transport")}
                  value={[mcp.transport]}
                  onUpdate={(v) => {
                    setDiscovered([]);
                    setMcp({
                      ...mcp,
                      transport: v[0] as "http" | "stdio",
                      endpoint: "",
                      command: "",
                    });
                  }}
                  options={[
                    { value: "http", content: "Streamable HTTP" },
                    {
                      value: "stdio",
                      content: s(
                        "stdio · в рабочей области",
                        "stdio · in workspace",
                      ),
                    },
                  ]}
                />
              </Flex>
              {mcp.transport === "http" ? (
                <Field
                  label={s("Адрес MCP", "MCP endpoint")}
                  maxLength={2000}
                  value={mcp.endpoint}
                  onChange={(endpoint) => {
                    setDiscovered([]);
                    setMcp({ ...mcp, endpoint });
                  }}
                  placeholder="https://example.com/mcp"
                  help={s(
                    "Укажите конечный HTTPS-адрес без параметров, ключей и перенаправлений. Для локальной сети, HTTP или нестандартного порта нужно разрешение в разделе «Администрирование → MCP».",
                    "Enter the final HTTPS endpoint without query parameters, credentials or redirects. Internal addresses, HTTP or other ports require approval under Administration → MCP.",
                  )}
                />
              ) : (
                <>
                  <FieldLabel
                    label={s("Команда и аргументы", "Command and arguments")}
                    help={h("command")}
                  />
                  <TextArea
                    minRows={4}
                    value={mcp.command}
                    onUpdate={(command) => setMcp({ ...mcp, command })}
                    controlProps={{
                      "aria-label": s(
                        "Команда и аргументы",
                        "Command and arguments",
                      ),
                    }}
                  />
                </>
              )}
              <FieldLabel
                label={s("Разрешённые инструменты", "Allowed tools")}
                help={h("allowed")}
              />
              {discovered.length ? (
                <Select
                  multiple
                  filterable
                  hasClear
                  aria-label={s("Разрешённые инструменты", "Allowed tools")}
                  value={mcp.tools
                    .split("\n")
                    .map((x) => x.trim())
                    .filter(Boolean)}
                  options={[
                    ...new Set([
                      ...discovered,
                      ...mcp.tools
                        .split("\n")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    ]),
                  ].map((name) => ({ value: name, content: name }))}
                  onUpdate={(tools) =>
                    setMcp({ ...mcp, tools: tools.join("\n") })
                  }
                />
              ) : (
                <TextArea
                  minRows={4}
                  maxRows={8}
                  value={mcp.tools}
                  onUpdate={(tools) => setMcp({ ...mcp, tools })}
                  controlProps={{
                    "aria-label": s("Разрешённые инструменты", "Allowed tools"),
                  }}
                />
              )}
              {mcp.id && mcp.transport === "http" && (
                <>
                  <Flex gap="spacing-2" alignItems="center">
                    <Button
                      disabled={
                        busy ||
                        !connections.some(
                          (connection) =>
                            connection.id === mcp.id &&
                            connection.transport === "http" &&
                            connection.endpoint === mcp.endpoint,
                        )
                      }
                      onClick={() =>
                        void act(async () => {
                          const result = await api.request<{
                            tools: { name: string }[];
                          }>("/mcp/" + mcp.id + "/discover", "POST");
                          setDiscovered(result.tools.map((t) => t.name));
                        })
                      }
                    >
                      {s(
                        "Получить список с моим ключом",
                        "Discover using my key",
                      )}
                    </Button>
                    <FieldHelp
                      label={s(
                        "Получить список с моим ключом",
                        "Discover using my key",
                      )}
                      help={h("discover")}
                    />
                  </Flex>
                  {discovered.length > 0 && (
                    <Flex direction="column" gap="spacing-2">
                      <Text color="secondary">{discovered.join(", ")}</Text>
                      <Flex gap="spacing-2" alignItems="center">
                        <Button
                          onClick={() =>
                            setMcp({ ...mcp, tools: discovered.join("\n") })
                          }
                        >
                          {s(
                            "Разрешить все найденные инструменты",
                            "Allow all discovered tools",
                          )}
                        </Button>
                        <FieldHelp
                          label={s(
                            "Разрешить все найденные инструменты",
                            "Allow all discovered tools",
                          )}
                          help={h("allowAll")}
                        />
                      </Flex>
                    </Flex>
                  )}
                </>
              )}
              <Flex alignItems="center" gap="spacing-2">
                <Checkbox
                  checked={mcp.enabled}
                  onUpdate={(enabled) => setMcp({ ...mcp, enabled })}
                >
                  {s("Доступно для выбора в чате", "Available in chat")}
                </Checkbox>
                <FieldHelp
                  label={s("Доступно для выбора в чате", "Available in chat")}
                  help={h("available")}
                />
              </Flex>
              <Text color="secondary">
                {s(
                  "Смена транспорта, адреса или команды удалит ключи и привязки OAuth всех пользователей этого подключения. Переименование и отключение сохраняют их. Сохранение не запускает программы.",
                  "Changing the transport, endpoint or command removes keys and OAuth credentials for everyone using this connection. Renaming or disabling preserves them. Saving does not run programs.",
                )}
              </Text>
            </Flex>
          )}
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={s("Отмена", "Cancel")}
          textButtonApply={s("Сохранить", "Save")}
          loading={busy}
          onClickButtonCancel={close}
          propsButtonApply={{
            disabled:
              !mcp?.name.trim() ||
              (!mcp.id && mcp.visibility === "project" && !mcp.projectId) ||
              (mcp.transport === "http"
                ? !mcp.endpoint.trim()
                : !mcp.command.trim()),
          }}
          onClickButtonApply={() =>
            void act(async () => {
              if (!mcp) return;
              const command = mcp.command
                  ? mcp.command.split("\n").filter(Boolean)
                  : [],
                tools = mcp.tools
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean);
              if (mcp.id)
                await api.request("/mcp/" + mcp.id, "PUT", {
                  name: mcp.name,
                  transport: mcp.transport,
                  endpoint: mcp.endpoint,
                  command,
                  allowed_tools: tools,
                  enabled: mcp.enabled,
                });
              else
                await api.request("/mcp/install", "POST", {
                  name: mcp.name,
                  transport: mcp.transport,
                  ...(mcp.transport === "http"
                    ? { endpoint: mcp.endpoint }
                    : { command }),
                  allowedTools: tools,
                  enabled: mcp.enabled,
                  visibility: mcp.visibility,
                  ...(mcp.visibility === "project"
                    ? { projectId: mcp.projectId }
                    : {}),
                });
              setMcp(null);
              setDiscovered([]);
            })
          }
        />
      </Dialog>
      <Dialog
        open={Boolean(credential)}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        maxWidth="s"
        fullWidth
      >
        <Dialog.Header caption={s("Личный ключ MCP", "Personal MCP key")} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            {err}
            <Text color="secondary">
              {s(
                "Этот ключ используется только вашими запросами. Пустое значение удаляет ключ.",
                "This key is used only by your requests. An empty value removes it.",
              )}
            </Text>
            <Field
              label="Bearer token"
              required={false}
              type="password"
              help={h("bearer")}
              maxLength={8000}
              value={token}
              onChange={setToken}
            />
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={s("Отмена", "Cancel")}
          textButtonApply={s("Сохранить", "Save")}
          loading={busy}
          onClickButtonCancel={close}
          onClickButtonApply={() =>
            void act(async () => {
              await api.request(
                "/mcp/" + credential!.id + "/credential",
                "PUT",
                { token },
              );
              setToken("");
              setCredential(null);
            })
          }
        />
      </Dialog>
    </Flex>
  );
}
