import { extensionHelp } from "./extension-help.ts";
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
  TextArea,
  TextInput,
} from "@gravity-ui/uikit";
import type { IdentityClient } from "@runoza/api-client";
import {
  localizedSkillDescription,
  type LibraryEntry,
} from "@runoza/contracts";
import { Field, LoadingPanel, FieldLabel, FieldHelp } from "@runoza/ui";
import { useDirtyGuard, useNavigationGuard } from "./NavigationGuard.tsx";

const categories: Record<string, string> = {
  "Office documents": "Офисные документы",
  "Software engineering": "Разработка ПО",
  Research: "Исследования",
  Images: "Изображения",
  "Browser and computer": "Браузер и компьютер",
  "Data analysis": "Анализ данных",
  General: "Общее",
};
const blank = {
  name: "",
  description: "",
  category: "",
  content: "",
  members: [] as string[],
};
const pageSize = 12;
export function SkillLibrary({
  api,
  locale,
  defaults = false,
}: {
  api: IdentityClient;
  locale: "ru" | "en";
  defaults?: boolean;
}) {
  const h = extensionHelp(locale);
  const ru = locale === "ru";
  const t = (r: string, en: string) => (ru ? r : en);
  const label = (v: string) =>
    ru && Object.hasOwn(categories, v) ? categories[v]! : v;
  const describe = (entry: LibraryEntry) =>
    localizedSkillDescription(entry, locale);
  const cache = useQueryClient();
  const guard = useNavigationGuard();
  const [query, search] = useState(""),
    [category, selectCategory] = useState(""),
    [kind, selectKind] = useState(""),
    [filter, selectFilter] = useState(""),
    [sort, selectSort] = useState("rank"),
    [page, setPage] = useState(0);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [editor, edit] = useState<"skill" | "set" | null>(null),
    [draft, setDraft] = useState(blank);
  const [details, show] = useState<string | null>(null);
  const reset = () => {
    edit(null);
    setDraft(blank);
  };
  const close = () => {
    if (!busy) guard.navigate(reset);
  };
  useDirtyGuard(
    !!editor && JSON.stringify(draft) !== JSON.stringify(blank),
    reset,
  );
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
  const selected = details ? byId.get(details) : undefined;
  const preview = useQuery({
    queryKey: ["extensions", "preview", selected?.versionId],
    enabled: !!selected?.versionId,
    queryFn: ({ signal }) =>
      api.request<{ content: string }>(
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
        (!kind || item.isSet === (kind === "set")) &&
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
        t(
          "Не удалось сохранить изменения. Проверьте поля и доступ к каталогу.",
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
  const field = (
    key: "name" | "description" | "category",
    name: string,
    max: number,
  ) => (
    <Field
      label={name}
      help={h(editor === "set" && key === "name" ? "setName" : key)}
      maxLength={max}
      value={draft[key]}
      onChange={(value) => setDraft({ ...draft, [key]: value })}
    />
  );
  if (library.isLoading)
    return <LoadingPanel label={t("Загрузка каталога", "Loading catalog")} />;
  if (library.isError)
    return (
      <Alert
        theme="danger"
        message={t("Каталог недоступен", "Catalog unavailable")}
        actions={
          <Button onClick={() => void library.refetch()}>
            {t("Повторить", "Retry")}
          </Button>
        }
      />
    );
  return (
    <Flex direction="column" gap="spacing-4" className="skill-library">
      <Flex direction="column" gap="spacing-2">
        <Text as="h2" variant="header-1">
          {defaults
            ? t("Скиллы по умолчанию", "Default skills")
            : t("Каталог организации", "Organization catalog")}
        </Text>
        <Text color="secondary">
          {defaults
            ? t(
                "Установите и закрепите скиллы для всех. Личный выбор имеет приоритет. Отключённые здесь скиллы остаются в каталоге.",
                "Install and pin skills for everyone. Personal choices take precedence. Items switched off here stay in the catalog.",
              )
            : t(
                "Установленные скиллы доступны агенту. Закрепите нужные, чтобы агент видел их названия и описания сразу.",
                "Install skills to make them available. Pin the ones whose names and descriptions the agent should see immediately.",
              )}
        </Text>
        <Text variant="caption-2" color="secondary">
          {t(
            "Настройка отдельного скилла важнее настройки набора. Общий скилл остаётся доступным через другие установленные наборы.",
            "An individual choice overrides a set. Shared skills stay available through other installed sets.",
          )}
        </Text>
      </Flex>
      {defaults ? (
        <Card view="outlined" padding="spacing-3">
          <Flex direction="column" gap="spacing-2">
            <Flex alignItems="center" gap="spacing-2">
              <Text variant="subheader-2">
                {t("Каталоги сервера", "Server directories")}
              </Text>
              <FieldHelp
                label={t("Каталоги сервера", "Server directories")}
                help={h("directories")}
              />
            </Flex>
            <Text color="secondary">
              {t(
                "Пути задаются в RUNOZA_SKILL_DIRECTORIES сервиса API. После изменения файлов обновите каталог.",
                "Configure paths in RUNOZA_SKILL_DIRECTORIES on the API service. Refresh after changing files.",
              )}
            </Text>
            {directories.isError ? (
              <Alert
                theme="danger"
                message={t(
                  "Не удалось получить пути",
                  "Could not load directories",
                )}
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
                        t(
                          "Сохранена предыдущая версия. Проверьте файлы в папках ",
                          "Kept the previous snapshot. Check files under ",
                        ) + errors.join(", "),
                      );
                    else
                      setNotice(
                        t(
                          "Записей из встроенных и серверных каталогов — ",
                          "Built-in and server entries — ",
                        ) + count,
                      );
                  })
                }
              >
                {t("Обновить каталог", "Refresh catalog")}
              </Button>
            </Flex>
          </Flex>
        </Card>
      ) : (
        <Flex wrap="wrap" gap="spacing-2">
          <Button
            view="action"
            onClick={() => {
              edit("skill");
              setError("");
            }}
          >
            {t("Опубликовать скилл", "Publish skill")}
          </Button>
          <Button
            view="outlined"
            onClick={() => {
              edit("set");
              setError("");
            }}
          >
            <Icon data={Layers} />
            {t("Создать набор", "Create set")}
          </Button>
        </Flex>
      )}
      {!editor && problem}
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
          placeholder={t(
            "Искать по задаче, автору или названию",
            "Search by task, author or name",
          )}
          controlProps={{
            "aria-label": t("Поиск по каталогу", "Search catalog"),
          }}
        />
        <FieldHelp
          label={t("Поиск по каталогу", "Search catalog")}
          help={h("librarySearch")}
        />
      </Flex>
      <Flex gap="spacing-2" wrap="wrap" className="skill-filters">
        {choice(t("Тип", "Type"), kind, selectKind, h("libraryType"), [
          ["", t("Все типы", "All types")],
          ["set", t("Наборы", "Sets")],
          ["skill", t("Скиллы", "Skills")],
        ])}
        {choice(
          t("Категория", "Category"),
          category,
          selectCategory,
          h("libraryCategory"),
          [
            ["", t("Все категории", "All categories")],
            ...[...new Set(items.map((x) => x.category))]
              .sort((a, b) => label(a).localeCompare(label(b), locale))
              .map((c) => [c, label(c)]),
          ],
        )}
        {choice(
          t("Фильтр", "Filter"),
          filter,
          selectFilter,
          h("libraryFilter"),
          [
            ["", t("Все записи", "All entries")],
            ["enabled", t("Установленные", "Installed")],
            ["pinned", t("Закреплённые", "Pinned")],
            ["builtin", t("Встроенные", "Built-in")],
            ["server", t("С сервера", "Server")],
            ["community", t("От пользователей", "Community")],
            ...(!defaults ? [["liked", t("Понравившиеся", "Liked")]] : []),
          ],
        )}
        {choice(t("Сортировка", "Sort"), sort, selectSort, h("librarySort"), [
          ["rank", t("По лайкам", "Most liked")],
          ["name", t("По названию", "By name")],
        ])}
      </Flex>
      <Text color="secondary" variant="caption-2">
        {result.length
          ? t("Найдено — ", "Results — ") + result.length
          : t(
              "Ничего не найдено. Измените запрос или фильтры.",
              "No results. Try changing the query or filters.",
            )}
      </Text>
      <div className="skill-grid">
        {result
          .slice(current * pageSize, (current + 1) * pageSize)
          .map((item) => {
            const { enabled, pinned } = state(item);
            const source =
              item.source === "builtin"
                ? t("Встроенный", "Built-in")
                : item.source === "server"
                  ? t("Сервер", "Server")
                  : t("Пользователь", "Community");
            const disabled = !!busy || (!defaults && !item.available);
            const canReset = defaults
              ? !item.isSet && !item.defaults.inherited
              : item.overridden;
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
                      ? t("Набор", "Set") + " · " + item.members.length
                      : t("Скилл", "Skill")}
                  </Label>
                  <Text color="secondary" variant="caption-2">
                    {label(item.category)}
                  </Text>
                </Flex>
                <Text variant="subheader-3">{item.name}</Text>
                <Text variant="caption-2" color="secondary">
                  {item.author} · {source}
                </Text>
                <Text>{describe(item)}</Text>
                <Flex
                  wrap="wrap"
                  gap="spacing-2"
                  alignItems="center"
                  className="skill-tile-detail"
                >
                  <Button size="s" view="flat" onClick={() => show(item.id)}>
                    {item.isSet
                      ? t("Состав набора", "View members")
                      : t("Инструкции", "Instructions")}
                  </Button>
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
                          ? t("Убрать лайк", "Unlike")
                          : t("Нравится", "Like")) +
                        " " +
                        item.name
                      }
                      onClick={() => update(item, !item.liked, false, true)}
                    >
                      <Icon data={item.liked ? HeartFill : Heart} />
                      {item.likes}
                    </Button>
                  )}
                </Flex>
                <Flex wrap="wrap" gap="spacing-2" alignItems="center">
                  <Flex alignItems="center" gap="spacing-2">
                    {defaults ? (
                      <Switch
                        checked={enabled}
                        disabled={disabled}
                        onUpdate={(value) => update(item, value)}
                      >
                        {t("Установить", "Install")}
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
                          ? t("Отключить", "Disable")
                          : t("Установить", "Install")}
                      </Button>
                    )}
                    <FieldHelp
                      label={t("Установка ", "Install ") + item.name}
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
                        {pinned
                          ? t("Открепить", "Unpin")
                          : t("Закрепить", "Pin")}
                      </Button>
                      <FieldHelp
                        label={t("Закрепление ", "Pin ") + item.name}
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
                          ? t("Как в наборе", "Use set default")
                          : t("По умолчанию", "Reset")}
                      </Button>
                      <FieldHelp
                        label={t("Сброс настроек ", "Reset ") + item.name}
                        help={h(defaults ? "resetDefault" : "reset")}
                      />
                    </Flex>
                  )}
                  {!item.available && (
                    <Text color="secondary">
                      {t(
                        "Отключено администратором",
                        "Disabled by administrator",
                      )}
                    </Text>
                  )}
                </Flex>
              </Card>
            );
          })}
      </div>
      {pages > 1 && (
        <Flex gap="spacing-3" alignItems="center" justifyContent="center">
          <Button disabled={!current} onClick={() => setPage(current - 1)}>
            {t("Назад", "Previous")}
          </Button>
          <Text>
            {current + 1} / {pages}
          </Text>
          <Button
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {t("Далее", "Next")}
          </Button>
        </Flex>
      )}
      <Dialog
        open={!!editor}
        fullWidth
        maxWidth="m"
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Dialog.Header
          caption={
            editor === "set"
              ? t("Создать набор", "Create set")
              : t("Опубликовать скилл", "Publish skill")
          }
        />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text>
              {t(
                "Публикацию увидят все пользователи организации. Не включайте личные данные и ключи.",
                "Everyone in this organization can see your publication. Leave out private data and credentials.",
              )}
            </Text>
            {editor && problem}
            {field("name", t("Название", "Name"), 100)}
            {field("description", t("Описание", "Description"), 500)}
            {field("category", t("Категория", "Category"), 64)}
            {editor === "set" ? (
              <Flex direction="column" gap="spacing-2" minWidth="0">
                <FieldLabel
                  label={t("Состав набора", "Set members")}
                  help={h("members")}
                />
                <Select
                  multiple
                  filterable
                  hasCounter
                  width="max"
                  aria-label={t("Состав набора", "Set members")}
                  placeholder={t(
                    "Выберите опубликованные скиллы",
                    "Choose shared skills",
                  )}
                  value={draft.members}
                  onUpdate={(members) => setDraft({ ...draft, members })}
                  options={items
                    .filter((s) => !s.isSet && s.available)
                    .map((s) => ({
                      value: s.id,
                      content: s.name + " · " + s.author,
                    }))}
                />
              </Flex>
            ) : (
              <Flex direction="column" gap="spacing-2">
                <FieldLabel
                  label={t("Инструкции", "Instructions")}
                  required
                  help={h("instructions")}
                />
                <TextArea
                  minRows={8}
                  maxRows={16}
                  controlProps={{
                    "aria-label": t("Инструкции", "Instructions"),
                    maxLength: 32000,
                  }}
                  placeholder={t(
                    "Инструкции в Markdown",
                    "Markdown instructions",
                  )}
                  value={draft.content}
                  onUpdate={(content) => setDraft({ ...draft, content })}
                />
              </Flex>
            )}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={t("Отмена", "Cancel")}
          textButtonApply={t("Опубликовать", "Publish")}
          loading={busy === "publish"}
          onClickButtonCancel={close}
          propsButtonApply={{
            disabled:
              !!busy ||
              ![draft.name, draft.description, draft.category].every((v) =>
                v.trim(),
              ) ||
              !(editor === "set" ? draft.members.length : draft.content.trim()),
          }}
          onClickButtonApply={() =>
            void save("publish", async () => {
              const { content, members, ...fields } = draft;
              await api.request("/skills/library", "POST", {
                ...fields,
                ...(editor === "set" ? { members } : { content }),
              });
              reset();
              search(draft.name);
              selectCategory("");
              selectKind("");
              selectFilter("");
              setPage(0);
              setNotice(
                t(
                  "Опубликовано в каталоге организации.",
                  "Published in the organization catalog.",
                ),
              );
            })
          }
        />
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) show(null);
        }}
        fullWidth
        maxWidth="m"
      >
        <Dialog.Header caption={selected?.name} />
        <Dialog.Body>
          <Flex direction="column" gap="spacing-3">
            <Text color="secondary">
              {selected?.author} · {selected && describe(selected)}
            </Text>
            {selected?.isSet ? (
              selected.members.map((id) => {
                const s = byId.get(id);
                return (
                  s && (
                    <Card key={id} view="outlined" padding="spacing-3">
                      <Flex direction="column" gap="spacing-1">
                        <Text variant="subheader-2">
                          {s.name} · {s.author}
                        </Text>
                        <Text>{describe(s)}</Text>
                        <Flex wrap="wrap" gap="spacing-2">
                          <Button view="flat" size="s" onClick={() => show(id)}>
                            {t("Инструкции", "Instructions")}
                          </Button>
                          <Text color="secondary">
                            {state(s).enabled
                              ? t("Установлен", "Installed")
                              : t("Отключён", "Disabled")}
                          </Text>
                        </Flex>
                      </Flex>
                    </Card>
                  )
                );
              })
            ) : preview.isError ? (
              <Alert
                theme="danger"
                message={t("Инструкции недоступны", "Instructions unavailable")}
              />
            ) : (
              <pre className="skill-preview">
                {preview.data?.content ?? "…"}
              </pre>
            )}
          </Flex>
        </Dialog.Body>
      </Dialog>
    </Flex>
  );
}
