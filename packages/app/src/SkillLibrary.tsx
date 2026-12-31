import { ruCopy } from "./locales/ru-labels.ts";
import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { SkillPublicationDialog } from "./SkillPublicationDialog.tsx";
import {
  SkillSummary,
  SkillMarkdown,
  SkillDocumentView,
  type SkillVersionView,
} from "./SkillDocumentView.tsx";
import { extensionHelp } from "./extension-help-locales.ts";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Heart,
  HeartFill,
  Layers,
  Magnifier,
  Pin,
  PinSlash,
} from "@gravity-ui/icons";
import {
  Alert,
  Button,
  Card,
  Dialog,
  Flex,
  Icon,
  Label,
  Select,
  Switch,
  Text,
  TextInput,
} from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import {
  skillCategories,
  skillCategory,
  categoryNames,
  localizedSkillDescription,
  type LibraryEntry,
} from "@runoza/contracts";
import { LoadingPanel, FieldHelp } from "@runoza/ui";
const pageSize = 12;
export function SkillLibrary({
  api,
  locale,
  defaults = false,
  sets = false,
}: {
  api: IdentityClient;
  locale: Language;
  defaults?: boolean;
  sets?: boolean;
}) {
  const h = extensionHelp(locale);
  const ru = locale === "ru";
  const t = (r: string, en: string) => (ru ? r : translate(locale, en));
  const label = (v: string) =>
    ru
      ? skillCategories[skillCategory(v)]
      : translate(locale, skillCategory(v));
  const describe = (entry: LibraryEntry) =>
    entry.source === "builtin"
      ? translate(locale, localizedSkillDescription(entry, locale))
      : entry.description;
  const cache = useQueryClient();

  const [query, search] = useState(""),
    [category, selectCategory] = useState(""),
    [kind, selectKind] = useState(""),
    [filter, selectFilter] = useState(""),
    [sort, selectSort] = useState("rank"),
    [page, setPage] = useState(0);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [editor, edit] = useState(false);
  const [trail, show] = useState<string[]>([]);
  const library = useQuery({
    queryKey: ["extensions", "library"],
    queryFn: ({ signal }) =>
      api.request<{ items: LibraryEntry[] }>(
        "/skills/library",
        "GET",
        undefined,
        { signal },
      ),
  });
  const directories = useQuery({
    queryKey: ["extensions", "skill-directories"],
    queryFn: ({ signal }) =>
      api.request<{ roots: string[] }>(
        "/admin/skill-directories",
        "GET",
        undefined,
        { signal },
      ),
    enabled: defaults,
  });
  const items = library.data?.items ?? [];
  const byId = new Map(items.map((item) => [item.id, item]));
  const selected = byId.get(trail.at(-1) ?? "");
  const related = selected?.isSet
    ? selected.members.flatMap((id) => byId.get(id) ?? [])
    : selected
      ? items.filter(
          (entry) => entry.isSet && entry.members.includes(selected.id),
        )
      : [];
  const setTools = selected?.isSet
    ? [
        ...new Set(
          related.flatMap((entry) => entry.manifest?.allowedTools ?? []),
        ),
      ].sort()
    : [];
  const preview = useQuery({
    queryKey: ["extensions", "preview", selected?.versionId],
    enabled: !!selected?.versionId,
    queryFn: ({ signal }) =>
      api.request<SkillVersionView>(
        "/skills/versions/" + selected?.versionId,
        "GET",
        undefined,
        { signal },
      ),
  });
  const state = (item: LibraryEntry) => (defaults ? item.defaults : item);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const result = items
    .filter((item) => {
      const fields = [
        item.name,
        item.description,
        describe(item),
        item.author,
        item.category,
        label(item.category),
        ...item.members.map((id) => byId.get(id)?.name),
      ]
        .join(" ")
        .toLowerCase();
      return (
        (defaults
          ? !kind || item.isSet === (kind === "set")
          : !!item.isSet === sets) &&
        (!category || category === item.category) &&
        (!filter ||
          (filter === "liked"
            ? item.liked
            : filter === "enabled"
              ? state(item).enabled
              : filter === "pinned"
                ? state(item).pinned
                : filter === "community"
                  ? item.source === "organization"
                  : item.source === filter)) &&
        words.every((word) => fields.includes(word))
      );
    })
    .sort(
      (a, b) =>
        (sort === "rank"
          ? b.likes - a.likes || Number(b.isSet) - Number(a.isSet)
          : 0) ||
        a.name.localeCompare(b.name, locale) ||
        a.id.localeCompare(b.id),
    );
  const pages = Math.ceil(result.length / pageSize);
  const current = Math.max(0, Math.min(pages - 1, page));
  async function save(id: string, perform: () => Promise<unknown>) {
    if (busy) return;
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await perform();
      await cache.invalidateQueries({ queryKey: ["extensions"] });
    } catch {
      setError(
        translate(
          locale,
          "Could not save changes. Check the fields and catalog access.",
        ),
      );
    } finally {
      setBusy("");
    }
  }
  const update = (
    item: LibraryEntry,
    enabled: boolean | null,
    pinned = false,
    like = false,
  ) =>
    void save(item.id, () =>
      api.request("/skills/library/" + item.id, "PUT", {
        action: like ? "like" : defaults ? "defaults" : "install",
        enabled,
        pinned,
      }),
    );
  function choice(
    name: string,
    value: string,
    set: (v: string) => void,
    help: string,
    fields: string[][],
  ) {
    return (
      <Flex alignItems="center" gap="spacing-2">
        <Select
          aria-label={name}
          value={[value]}
          onUpdate={(values) => {
            set(values[0] ?? "");
            setPage(0);
          }}
          options={fields.map(([id, text]) => ({ value: id!, content: text }))}
        />
        <FieldHelp label={name} help={help} />
      </Flex>
    );
  }
  const problem = error && (
    <Alert theme="danger" message={error} onClose={() => setError("")} />
  );
  const sourceName = (item: LibraryEntry) =>
    item.source === "builtin"
      ? translate(locale, "Built-in")
      : item.source === "server"
        ? translate(locale, "Server")
        : translate(locale, "Community");
  function actions(item: LibraryEntry) {
    const { enabled, pinned } = state(item);
    const disabled = !!busy || (!defaults && !item.available);
    const canReset = defaults
      ? !item.isSet && !item.defaults.inherited
      : item.overridden;

    return (
      <Flex
        className="skill-actions"
        wrap="wrap"
        gap="spacing-2"
        alignItems="center"
      >
        {defaults ? (
          <Text color="secondary">♥ {item.likes}</Text>
        ) : (
          <Button
            view={item.liked ? "outlined-info" : "flat"}
            size="s"
            disabled={!!busy}
            selected={item.liked}
            aria-label={
              (item.liked
                ? translate(locale, "Unlike")
                : translate(locale, "Like")) +
              " " +
              item.name
            }
            onClick={() => update(item, !item.liked, false, true)}
          >
            <Icon data={item.liked ? HeartFill : Heart} />
            {item.likes}
          </Button>
        )}
        <Flex alignItems="center" gap="spacing-2">
          {defaults ? (
            <Switch
              checked={enabled}
              disabled={disabled}
              onUpdate={(value) => update(item, value)}
            >
              {translate(locale, "Install")}
            </Switch>
          ) : (
            <Button
              view={enabled ? "outlined" : "action"}
              size="s"
              disabled={disabled}
              loading={busy === item.id}
              onClick={() => update(item, !enabled)}
            >
              {enabled
                ? t(ruCopy.SkillLibrary.Disable, "Disable")
                : translate(locale, "Install")}
            </Button>
          )}
          <FieldHelp
            label={translate(locale, "Install ") + item.name}
            help={h(defaults ? "installDefault" : "install")}
          />
        </Flex>
        {enabled && !item.manifest?.manualOnly && (
          <Flex alignItems="center" gap="spacing-2">
            <Button
              size="s"
              view={pinned ? "outlined" : "flat"}
              disabled={disabled}
              onClick={() => update(item, true, !pinned)}
            >
              <Icon data={pinned ? PinSlash : Pin} />
              {pinned ? translate(locale, "Unpin") : translate(locale, "Pin")}
            </Button>
            <FieldHelp
              label={t(ruCopy.SkillLibrary["Pin "], "Pin ") + item.name}
              help={h("pinLibrary")}
            />
          </Flex>
        )}
        {canReset && (
          <Flex alignItems="center" gap="spacing-2">
            <Button
              view="flat"
              size="s"
              disabled={disabled}
              onClick={() => update(item, null)}
            >
              {defaults
                ? translate(locale, "Use set default")
                : translate(locale, "Reset")}
            </Button>
            <FieldHelp
              label={translate(locale, "Reset ") + item.name}
              help={h(defaults ? "resetDefault" : "reset")}
            />
          </Flex>
        )}
        {!item.available && (
          <Text color="secondary">
            {t(
              ruCopy.SkillLibrary["Disabled by administrator"],
              "Disabled by administrator",
            )}
          </Text>
        )}
      </Flex>
    );
  }
  if (library.isLoading)
    return <LoadingPanel label={translate(locale, "Loading catalog")} />;
  if (library.isError)
    return (
      <Alert
        theme="danger"
        message={translate(locale, "Catalog unavailable")}
        actions={
          <Button onClick={() => void library.refetch()}>
            {translate(locale, "Retry")}
          </Button>
        }
      />
    );
  return (
    <Flex direction="column" gap="spacing-4" className="skill-library">
      <Flex direction="column" gap="spacing-2">
        <Text as="h2" variant="header-1">
          {defaults
            ? translate(locale, "Default skills")
            : sets
              ? translate(locale, "Skill sets")
              : translate(locale, "Skills")}
        </Text>
        <Text color="secondary">
          {defaults
            ? translate(
                locale,
                "Install and pin skills for everyone. Personal choices take precedence. Items switched off here stay in the catalog.",
              )
            : translate(
                locale,
                "Install skills to make them available. Pin the ones whose names and descriptions the agent should see immediately.",
              )}
        </Text>
        <Text variant="caption-2" color="secondary">
          {translate(
            locale,
            "An individual choice overrides a set. Shared skills stay available through other installed sets.",
          )}
        </Text>
      </Flex>
      {defaults ? (
        <Card view="outlined" padding="spacing-3">
          <Flex direction="column" gap="spacing-2">
            <Flex alignItems="center" gap="spacing-2">
              <Text variant="subheader-2">
                {translate(locale, "Server directories")}
              </Text>
              <FieldHelp
                label={translate(locale, "Server directories")}
                help={h("directories")}
              />
            </Flex>
            <Text color="secondary">
              {translate(
                locale,
                "Configure paths in RUNOZA_SKILL_DIRECTORIES on the API service. Refresh after changing files.",
              )}
            </Text>
            {directories.isError ? (
              <Alert
                theme="danger"
                message={translate(locale, "Could not load directories")}
              />
            ) : (
              directories.data?.roots.map((root) => (
                <Text key={root} variant="code-1">
                  {root}
                </Text>
              ))
            )}
            <Flex>
              <Button
                disabled={!!busy}
                loading={busy === "refresh"}
                onClick={() =>
                  void save("refresh", async () => {
                    const { errors, count } = await api.request<{
                      errors: string[];
                      count: number;
                    }>("/admin/skill-directories/refresh", "POST", {});
                    if (errors.length)
                      setError(
                        translate(
                          locale,
                          "Kept the previous snapshot. Check files under ",
                        ) + errors.join(", "),
                      );
                    else
                      setNotice(
                        translate(locale, "Built-in and server entries — ") +
                          count,
                      );
                  })
                }
              >
                {translate(locale, "Refresh catalog")}
              </Button>
            </Flex>
          </Flex>
        </Card>
      ) : (
        <Flex wrap="wrap" gap="spacing-2">
          <Button
            view="action"
            onClick={() => {
              edit(true);
              setError("");
              setNotice("");
            }}
          >
            {sets ? (
              <>
                <Icon data={Layers} />
                {translate(locale, "Create set")}
              </>
            ) : (
              translate(locale, "Publish skill")
            )}
          </Button>
        </Flex>
      )}
      {!editor && !selected && problem}
      {notice && (
        <Alert theme="success" message={notice} onClose={() => setNotice("")} />
      )}
      <Flex alignItems="center" gap="spacing-2">
        <TextInput
          hasClear
          startContent={<Icon data={Magnifier} size={16} />}
          value={query}
          onUpdate={(v) => {
            search(v);
            setPage(0);
          }}
          placeholder={translate(locale, "Search by task, author or name")}
          controlProps={{
            "aria-label": t(
              ruCopy.SkillLibrary["Search catalog"],
              "Search catalog",
            ),
          }}
        />
        <FieldHelp
          label={t(ruCopy.SkillLibrary["Search catalog"], "Search catalog")}
          help={h("librarySearch")}
        />
      </Flex>
      <Flex gap="spacing-2" wrap="wrap" className="skill-filters">
        {defaults &&
          choice(
            translate(locale, "Type"),
            kind,
            selectKind,
            h("libraryType"),
            [
              ["", translate(locale, "All types")],
              ["set", translate(locale, "Sets")],
              ["skill", translate(locale, "Skills")],
            ],
          )}
        {choice(
          translate(locale, "Category"),
          category,
          selectCategory,
          h("libraryCategory"),
          [
            ["", translate(locale, "All categories")],
            ...categoryNames
              .filter((c) =>
                items.some(
                  (entry) =>
                    (defaults || !!entry.isSet === sets) &&
                    entry.category === c,
                ),
              )
              .sort((a, b) => label(a).localeCompare(label(b), locale))
              .map((c) => [c, label(c)]),
          ],
        )}
        {choice(
          translate(locale, "Filter"),
          filter,
          selectFilter,
          h("libraryFilter"),
          [
            ["", translate(locale, "All entries")],
            ["enabled", translate(locale, "Installed")],
            ["pinned", t(ruCopy.SkillLibrary.Pinned, "Pinned")],
            ["builtin", t(ruCopy.SkillLibrary["Built-in"], "Built-in")],
            ["server", t(ruCopy.SkillLibrary.Server, "Server")],
            ["community", t(ruCopy.SkillLibrary.Community, "Community")],
            ...(!defaults ? [["liked", translate(locale, "Liked")]] : []),
          ],
        )}
        {choice(translate(locale, "Sort"), sort, selectSort, h("librarySort"), [
          ["rank", translate(locale, "Most liked")],
          ["name", translate(locale, "By name")],
        ])}
      </Flex>
      <Text color="secondary" variant="caption-2">
        {result.length
          ? translate(locale, "Results — ") + result.length
          : translate(locale, "No results. Try changing the query or filters.")}
      </Text>
      <div className="skill-grid">
        {result
          .slice(current * pageSize, (current + 1) * pageSize)
          .map((item) => {
            const source = sourceName(item);
            return (
              <Card
                view="outlined"
                key={item.id}
                padding="spacing-4"
                className="skill-tile"
              >
                <Flex wrap="wrap" gap="spacing-2" alignItems="center">
                  <Label theme={item.isSet ? "info" : "normal"}>
                    {item.isSet
                      ? translate(locale, "Set") + " · " + item.members.length
                      : t(ruCopy.SkillLibrary.Skill, "Skill")}
                  </Label>
                  <Text color="secondary" variant="caption-2">
                    {label(item.category)}
                  </Text>
                </Flex>
                <button
                  className="skill-card-title"
                  type="button"
                  onClick={() => {
                    show([item.id]);
                    setError("");
                  }}
                >
                  {item.name}
                </button>
                <Text variant="caption-2" color="secondary">
                  {item.author} · {source}
                </Text>
                <SkillSummary content={describe(item)} />
                <div className="skill-tile-detail">{actions(item)}</div>
              </Card>
            );
          })}
      </div>
      {pages > 1 && (
        <Flex gap="spacing-3" alignItems="center" justifyContent="center">
          <Button disabled={!current} onClick={() => setPage(current - 1)}>
            {translate(locale, "Previous")}
          </Button>
          <Text>
            {current + 1} / {pages}
          </Text>
          <Button
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {translate(locale, "Next")}
          </Button>
        </Flex>
      )}
      {editor && (
        <SkillPublicationDialog
          api={api}
          locale={locale}
          items={items}
          set={sets}
          onClose={() => edit(false)}
          onPublish={(name) => {
            edit(false);
            search(name);
            selectCategory("");
            selectFilter("");
            setPage(0);
            setNotice(
              translate(locale, "Published in the organization catalog."),
            );
          }}
        />
      )}
      {selected && (
        <Dialog
          open
          key={selected.id}
          fullWidth
          maxWidth="l"
          onOpenChange={(open) => {
            if (!open) show([]);
          }}
        >
          <Dialog.Header caption={selected.name} />
          <Dialog.Body>
            <Flex gap="spacing-3" direction="column" className="skill-document">
              {trail.length > 1 && (
                <Flex>
                  <Button view="flat" onClick={() => show(trail.slice(0, -1))}>
                    ← {byId.get(trail.at(-2)!)?.name}
                  </Button>
                </Flex>
              )}
              <Flex gap="spacing-2" wrap="wrap" alignItems="center">
                <Label theme="info">
                  {selected.isSet
                    ? translate(locale, "Skill set")
                    : t(ruCopy.SkillLibrary.Skill, "Skill")}
                </Label>
                <Label>{label(selected.category)}</Label>
                <Text color="secondary">
                  {selected.author} · {sourceName(selected)}
                  {selected.version ? " · v" + selected.version : ""}
                </Text>
              </Flex>
              {actions(selected)}
              {problem}
              <SkillMarkdown content={describe(selected)} />
              {setTools.length > 0 && (
                <>
                  <Text variant="subheader-2">
                    {translate(locale, "Member tools")}
                  </Text>
                  <Flex wrap="wrap" gap="spacing-1">
                    {setTools.map((name) => (
                      <Label key={name}>{name}</Label>
                    ))}
                  </Flex>
                </>
              )}
              <Text variant="subheader-2">
                {selected.isSet
                  ? translate(locale, "Set members")
                  : translate(locale, "Included in sets")}{" "}
                · {related.length}
              </Text>
              {related.length === 0 && (
                <Text color="secondary">
                  {selected.isSet
                    ? translate(locale, "No available skills")
                    : translate(locale, "Not in any sets yet")}
                </Text>
              )}
              {related.map((entry) => (
                <div key={entry.id} className="skill-related">
                  <button
                    className="skill-card-title"
                    type="button"
                    onClick={() =>
                      show(
                        trail.includes(entry.id)
                          ? trail.slice(0, trail.indexOf(entry.id) + 1)
                          : [...trail, entry.id],
                      )
                    }
                  >
                    {entry.name}
                  </button>
                  <Text color="secondary" variant="caption-2">
                    {entry.author} · ♥ {entry.likes} ·{" "}
                    {state(entry).enabled
                      ? t(ruCopy.SkillLibrary.Installed, "Installed")
                      : t(ruCopy.SkillLibrary.Disabled, "Disabled")}
                  </Text>
                  <SkillSummary content={describe(entry)} />
                </div>
              ))}
              {!selected.isSet &&
                (preview.isError ? (
                  <Alert
                    theme="danger"
                    message={translate(locale, "Instructions unavailable")}
                  />
                ) : preview.data ? (
                  <SkillDocumentView
                    data={preview.data}
                    locale={locale}
                    url={(path) =>
                      api.url(
                        "/skills/versions/" +
                          selected.versionId +
                          "/resource?path=" +
                          encodeURIComponent(path),
                      )
                    }
                  />
                ) : (
                  <LoadingPanel label={translate(locale, "Loading skill")} />
                ))}
            </Flex>
          </Dialog.Body>
        </Dialog>
      )}
    </Flex>
  );
}
