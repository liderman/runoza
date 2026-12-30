import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { LanguagePicker } from "@runoza/ui";
import { FieldHelp } from "@runoza/ui";
import { artifactLabels } from "./artifact-labels.ts";
import { HistoryControls } from "./HistoryControls.tsx";
import { brandMark } from "./BrandLogo.tsx";
import { ConversationHeader } from "./ConversationHeader.tsx";
import type { Conversation, ProjectView } from "@runoza/contracts";
import { useState, type ReactNode } from "react";
import {
  PageLayout,
  PageLayoutAside,
  MobileHeader,
  type AsideHeaderItem,
} from "@gravity-ui/navigation";
import {
  Layers,
  Comments,
  Clock,
  PencilToSquare,
  Folder,
  Cpu,
  Person,
  Gear,
  Moon,
  Sun,
  ArrowRightFromSquare,
} from "@gravity-ui/icons";
import {
  Box,
  Flex,
  Text,
  Button,
  Icon,
  Tooltip,
  TextInput,
  Menu,
  MenuItem,
  Label,
  useLayoutContext,
} from "@gravity-ui/uikit";
import { translator } from "./locales.ts";
import { chatText } from "./chat-locales.ts";
import { resourceText } from "./resource-locales.ts";
import { uxText } from "./ux-locales.ts";
type NavigationItem = Omit<AsideHeaderItem, "onItemClick"> & {
  onItemClick: () => void;
};
export type AppPage =
  | "chat"
  | "artifacts"
  | "extensions"
  | "schedules"
  | "resources"
  | "providers"
  | "models"
  | "account"
  | "admin";
export function AppShell({
  children,
  chats,
  projects,
  activeChat,
  onOpenChat,
  onOpenProject,
  page,
  onNavigate,
  locale,
  email,
  admin,
  systemAdmin,
  onLanguage,
  onTheme,
  onLogout,
  theme,
  busy,
  unreadTasks = 0,
}: {
  unreadTasks?: number;
  children: ReactNode;
  chats: Conversation[];
  projects: ProjectView[];
  activeChat: string | null;
  onOpenChat: (id: string | null, project?: string) => void;
  onOpenProject: (id: string) => void;
  page: AppPage;
  onNavigate: (page: AppPage) => void;
  locale: Language;
  email: string;
  admin: boolean;
  systemAdmin: boolean;
  onLanguage: (value: Language) => void;
  onTheme: () => void;
  onLogout: () => void;
  theme: "light" | "dark";
  busy: boolean;
}) {
  const [query, setQuery] = useState("");
  const [headerHost, setHeaderHost] = useState<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem("runoza:sidebar-groups") ?? "{}");
    } catch {
      return {};
    }
  });
  const [compact, setCompact] = useState(
      localStorage.getItem("runoza:sidebar-compact") === "true",
    ),
    { isMediaActive } = useLayoutContext(),
    t = translator(locale),
    ct = chatText(locale),
    rt = resourceText(locale),
    u = uxText(locale);
  const pages = [
    {
      id: "artifacts" as const,
      title: artifactLabels[locale].title,
      icon: Layers,
    },
    {
      id: "schedules" as const,
      title: locale === "ru" ? "Задания" : translate(locale, "Tasks"),
      icon: Clock,
    },
    { id: "chat" as const, title: ct("chat"), icon: Comments },
    {
      id: "extensions" as const,
      title: locale === "ru" ? "Расширения" : translate(locale, "Extensions"),
      icon: Cpu,
    },
    { id: "resources" as const, title: rt("resources"), icon: Folder },
    ...(systemAdmin
      ? [
          { id: "providers" as const, title: ct("providers"), icon: Cpu },
          {
            id: "models" as const,
            title: locale === "ru" ? "Модели" : translate(locale, "Models"),
            icon: Cpu,
          },
        ]
      : []),
    { id: "account" as const, title: t("account"), icon: Person },
    ...(admin ? [{ id: "admin" as const, title: t("admin"), icon: Gear }] : []),
  ];
  const ru = locale === "ru";
  const matches = (value: string) =>
    value.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale));
  const matchingProjects = projects.filter(
    (p) =>
      matches(p.name) ||
      chats.some((c) => c.project_id === p.id && matches(c.title)),
  );
  const groups = [
    ...matchingProjects.map((p) => ({
      id: p.id,
      title: p.name,
      icon: Folder,
      project: p,
    })),
    {
      id: "recent",
      project: undefined,
      title: ru ? "Недавние диалоги" : translate(locale, "Recent chats"),
      icon: Comments,
    },
  ];
  const activityLabel = (state: string) =>
    ({
      queued: ru ? "В очереди" : translate(locale, "Queued"),
      waiting_input: ru
        ? "Нужен ваш ответ"
        : translate(locale, "Needs your input"),
      waiting_approval: ru
        ? "Ждёт разрешения"
        : translate(locale, "Awaiting approval"),
    })[state] ?? (ru ? "Выполняется" : translate(locale, "Working"));
  const activity = (c: Conversation) =>
    c.active_state ? (
      <Tooltip content={activityLabel(c.active_state)}>
        <span
          role="img"
          aria-label={activityLabel(c.active_state)}
          className={`chat-activity-dot chat-activity-dot--${c.active_state}`}
        />
      </Tooltip>
    ) : undefined;
  const desktop = isMediaActive("m");
  const [showAll, setShowAll] = useState<Record<string, boolean>>({});
  const recent = [...chats].sort(
    (a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
  );
  const newLabel = ru ? "Новая беседа" : translate(locale, "New chat");
  const items: NavigationItem[] = groups.flatMap(({ id, project }) => {
    const matchesGroup = recent.filter((c) =>
      project
        ? c.project_id === id && (matches(c.title) || matches(project.name))
        : matches(c.title),
    );
    const limited = project && !query && matchesGroup.length > 5;
    const visible =
      limited && !showAll[id] ? matchesGroup.slice(0, 5) : matchesGroup;
    const rows: NavigationItem[] = visible.map((c) => ({
      id: id + ":" + c.id,
      title: (
        <span
          className={
            project ? "sidebar-chat sidebar-chat--nested" : "sidebar-chat"
          }
        >
          {c.title}
        </span>
      ),
      tooltipText: c.title,
      rightAdornment: activity(c),
      groupId: id,
      current: page === "chat" && activeChat === c.id,
      onItemClick: () => onOpenChat(c.id, c.project_id ?? ""),
    }));
    if (limited)
      rows.push({
        id: "more:" + id,
        groupId: id,
        title: (
          <Text color="secondary" className="sidebar-chat sidebar-chat--nested">
            {showAll[id]
              ? ru
                ? "Свернуть список"
                : translate(locale, "Show less")
              : ru
                ? "Показать все"
                : translate(locale, "Show all")}
          </Text>
        ),
        onItemClick: () => setShowAll((v) => ({ ...v, [id]: !v[id] })),
      });
    if (compact && desktop && project && project.role !== "viewer")
      rows.unshift({
        id: "new:" + id,
        title: newLabel,
        icon: PencilToSquare,
        groupId: id,
        onItemClick: () => onOpenChat(null, id),
      });
    return rows;
  });
  const toggleGroup = (id: string) =>
    setCollapsed((v) => {
      const next = { ...v, [id]: !v[id] };
      localStorage.setItem("runoza:sidebar-groups", JSON.stringify(next));
      return next;
    });
  function groupHeader(group: (typeof groups)[number]) {
    const { id, title, project } = group;
    return (
      <Flex
        alignItems="center"
        minWidth="0"
        className="sidebar-group"
        width="100%"
      >
        <Button
          view="flat-secondary"
          width="max"
          className="sidebar-group-link"
          title={title}
          aria-expanded={Boolean(query) || !collapsed[id]}
          onClick={() => toggleGroup(id)}
        >
          {project && <Icon data={Folder} size={16} />}
          <span className="sidebar-group-title">{title}</span>
        </Button>
        {project && project.role !== "viewer" && (
          <Tooltip content={newLabel}>
            <Button
              className="sidebar-new-chat"
              view="flat-secondary"
              size="s"
              aria-label={newLabel + " · " + title}
              onClick={() => {
                setMobileMenuEpoch((v) => v + 1);
                onOpenChat(null, id);
              }}
            >
              <Icon data={PencilToSquare} size={16} />
            </Button>
          </Tooltip>
        )}
      </Flex>
    );
  }
  const flatItems: NavigationItem[] = groups.flatMap((group) => {
    const rows = items
      .filter((item) => item.groupId === group.id)
      .map(({ groupId, ...item }) => {
        if (groupId !== "recent") return item;
        // A flat recent list doesn't need Navigation's leading icon column.
        return {
          ...item,
          itemWrapper: () => (
            <Button
              view="flat"
              width="max"
              className="sidebar-recent"
              title={String(item.tooltipText)}
              selected={item.current}
              aria-current={item.current ? "page" : undefined}
              onClick={item.onItemClick}
            >
              {item.title}
              {item.rightAdornment}
            </Button>
          ),
        };
      });
    return [
      {
        id: "group:" + group.id,
        title: group.title,
        icon: group.icon,
        onItemClick: () => toggleGroup(group.id),
        itemWrapper: () => groupHeader(group),
      },
      ...(query || !collapsed[group.id] ? rows : []),
    ];
  });
  const primary: NavigationItem[] = [
    {
      id: "new",
      title: ct("newChat"),
      icon: PencilToSquare,
      onItemClick: () => onOpenChat(null),
    },
    {
      id: "projects",
      title: ru ? "Проекты" : translate(locale, "Projects"),
      icon: Folder,
      onItemClick: () => onOpenProject(""),
    },
  ];
  primary.push({
    id: "artifacts",
    title: artifactLabels[locale].title,
    icon: Layers,
    current: page === "artifacts",
    onItemClick: () => onNavigate("artifacts"),
  });
  primary.push({
    id: "extensions",
    title: ru ? "Расширения" : translate(locale, "Extensions"),
    icon: Cpu,
    current: page === "extensions",
    onItemClick: () => onNavigate("extensions"),
  });
  primary.push({
    id: "schedules",
    title: ru ? "Задания" : translate(locale, "Tasks"),
    icon: Clock,
    rightAdornment:
      unreadTasks > 0 ? (
        <Label theme="info" size="xs">
          {unreadTasks}
        </Label>
      ) : undefined,
    tooltipText:
      unreadTasks > 0
        ? (ru ? "Новые результаты: " : translate(locale, "New results: ")) +
          unreadTasks
        : undefined,
    current: page === "schedules",
    onItemClick: () => onNavigate("schedules"),
  });
  const search = (
    <Flex padding="spacing-3" alignItems="center" gap="spacing-2">
      <TextInput
        value={query}
        onUpdate={setQuery}
        placeholder={
          ru ? "Поиск в списке…" : translate(locale, "Search this list…")
        }
        controlProps={{
          "aria-label": ru ? "Поиск бесед" : translate(locale, "Search chats"),
        }}
        hasClear
      />
      <FieldHelp
        label={ru ? "Поиск бесед" : translate(locale, "Search chats")}
        help={
          ru
            ? "Введите часть названия беседы или проекта. Поиск проверяет заголовки в этом списке. Очистите поле, чтобы вернуть все беседы."
            : translate(
                locale,
                "Enter part of a chat or project name. Search matches titles in this list. Clear it to show all chats again.",
              )
        }
      />
    </Flex>
  );
  const [mobileMenuEpoch, setMobileMenuEpoch] = useState(0);
  const footer = (small = false) => (
    <Flex
      direction="column"
      gap="spacing-2"
      paddingBlock="spacing-2"
      minWidth="0"
      alignItems={small ? "center" : "stretch"}
    >
      <Menu
        trigger={
          <Button
            view="flat"
            width={small ? "auto" : "max"}
            title={small ? u("settings") : undefined}
            className={small ? undefined : "settings-trigger"}
            aria-label={u("settings")}
          >
            <Icon data={Gear} size={16} />
            {!small && u("settings")}
          </Button>
        }
      >
        {pages
          .filter(
            (p) =>
              ![
                "chat",
                "resources",
                "artifacts",
                "extensions",
                "schedules",
              ].includes(p.id),
          )
          .map((p) => (
            <MenuItem
              key={p.id}
              onClick={() => {
                setMobileMenuEpoch((v) => v + 1);
                onNavigate(p.id);
              }}
            >
              {p.title}
            </MenuItem>
          ))}
      </Menu>
      {!small && (
        <Text
          className="sidebar-email"
          variant="caption-2"
          color="secondary"
          ellipsis
          title={email}
        >
          {email}
        </Text>
      )}
      <Flex
        gap="spacing-1"
        direction={small ? "column" : "row"}
        paddingInline={small ? "0" : "spacing-2"}
        wrap="nowrap"
        alignItems="center"
      >
        <LanguagePicker
          compact
          locale={locale}
          onChange={onLanguage}
          disabled={busy}
        />
        <Tooltip content={t("theme")}>
          <Button view="flat" aria-label={t("theme")} onClick={onTheme}>
            <Icon data={theme === "light" ? Moon : Sun} />
          </Button>
        </Tooltip>

        <Tooltip content={t("logout")}>
          <Button
            view="flat"
            aria-label={t("logout")}
            disabled={busy}
            onClick={onLogout}
          >
            <Icon data={ArrowRightFromSquare} />
          </Button>
        </Tooltip>
      </Flex>
    </Flex>
  );
  const content = () =>
    page === "chat" ? (
      children
    ) : (
      <Box
        padding={{ xs: "spacing-4", m: "spacing-8" }}
        minWidth="0"
        maxWidth="100%"
      >
        <Flex
          direction="column"
          gap="spacing-6"
          maxWidth="76rem"
          marginInline="auto"
        >
          {!["artifacts", "extensions", "schedules"].includes(page) && (
            <Flex direction="column" gap="spacing-2">
              <Text as="h1" variant="header-2">
                {pages.find((p) => p.id === page)?.title}
              </Text>
              {
                <Text color="secondary">
                  {page === "models"
                    ? ru
                      ? "Доступность моделей и параметры рассуждений."
                      : translate(
                          locale,
                          "Model availability and reasoning settings.",
                        )
                    : u(
                        page === "resources"
                          ? "projectsHint"
                          : page === "providers"
                            ? "providersHint"
                            : page === "admin"
                              ? "adminHint"
                              : "accountHint",
                      )}
                </Text>
              }
            </Flex>
          )}
          {children}
        </Flex>
      </Box>
    );
  return (
    <ConversationHeader.Provider value={headerHost}>
      <PageLayout
        menuDensity="compact"
        compact={compact}
        topAlert={
          window.runozaDesktop?.platform === "darwin"
            ? {
                render: () => (
                  <div className="desktop-titlebar">
                    <HistoryControls locale={locale} />
                    <div
                      className="desktop-titlebar-content"
                      ref={setHeaderHost}
                    />
                    {page !== "chat" && (
                      <Text color="secondary" ellipsis>
                        {pages.find((p) => p.id === page)?.title || "Runóza"}
                      </Text>
                    )}
                  </div>
                ),
              }
            : undefined
        }
      >
        {desktop && (
          <PageLayoutAside
            logo={{
              text: "Runóza",
              iconSrc: brandMark,
              iconSize: 32,
              textSize: 20,
              href: "/",
              "aria-label": ru
                ? "Runóza · Главная"
                : translate(locale, "Runóza · Home"),
              onClick: (event) => {
                event.preventDefault();
                onNavigate("chat");
              },
            }}
            onChangeCompact={(value) => {
              setCompact(value);
              localStorage.setItem("runoza:sidebar-compact", String(value));
            }}
            collapseTitle={u("collapse")}
            expandTitle={u("expand")}
            subheaderItems={primary}
            aboveMenuContent={
              !compact && (
                <>
                  {search}
                  {query && !items.length && (
                    <Box padding="spacing-3">
                      <Text color="secondary">
                        {ru
                          ? "Ничего не найдено"
                          : translate(locale, "No matches")}
                      </Text>
                    </Box>
                  )}
                </>
              )
            }
            hideSectionDividers
            menuItems={compact ? items : flatItems}
            menuGroups={compact ? groups : undefined}
            menuOverflow="scroll"
            renderFooter={() => footer(compact)}
          />
        )}
        <Flex
          as="main"
          direction="column"
          flex="1"
          marginBlockStart={
            window.runozaDesktop?.platform === "darwin"
              ? "var(--gn-top-alert-height, 44px)"
              : "0"
          }
          minWidth="0"
          className={page === "chat" ? "conversation-main" : undefined}
        >
          {!desktop && (
            <MobileHeader
              key={mobileMenuEpoch}
              logo={{
                text: "Runóza",
                iconSrc: brandMark,
                iconSize: 28,
                href: "/",
                onClick: (event) => {
                  event.preventDefault();
                  onNavigate("chat");
                },
              }}
              burgerOpenTitle={u("openMenu")}
              burgerCloseTitle={u("closeMenu")}
              burgerMenu={{
                items: [...primary, ...flatItems].map((item) => {
                  const group = groups.find((g) => item.id === "group:" + g.id);
                  return {
                    id: item.id,
                    title: item.title,
                    icon: item.icon,
                    current: item.current,
                    onItemClick: item.onItemClick,
                    closeMenuOnClick: !group && !item.id.startsWith("more:"),
                    ...(group ? { itemWrapper: () => groupHeader(group) } : {}),
                  };
                }),
                renderFooter: () => footer(),
              }}
            />
          )}
          {content()}
        </Flex>
      </PageLayout>
    </ConversationHeader.Provider>
  );
}
