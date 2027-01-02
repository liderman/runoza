import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Checkbox,
  Flex,
  Text,
  TextInput,
  TextArea,
  Select,
  Alert,
  Label,
  Loader,
  Dialog,
} from "@gravity-ui/uikit";
import { Panel } from "@runoza/ui";
import type { Language } from "@runoza/ui/language";
import { IdentityApiError, type IdentityClient } from "@runoza/api-client";
import {
  readMemoryArchive,
  writeMemoryArchive,
  portableMemory,
  type MemoryConfig,
} from "@runoza/contracts";
import { memoryLabels } from "./memory-locales.ts";

type Props = { api: IdentityClient; locale: Language; project?: string };
type Item = {
  id: string;
  version: number;
  text: string;
  topic: string;
  kind: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  message_id?: string;
  evidence_id?: string;
  status: string;
  versions?: Item[];
  target_id?: string;
};
type List = {
  items: Item[];
  summary: Item[];
  role: string;
  active: boolean;
  enabled: boolean;
  privateProject: boolean;
  preferences: boolean;
  collect: boolean;
  extract: boolean;
  review: number;
  next: number | null;
};
function download(value: string | Uint8Array, type: string) {
  const url = URL.createObjectURL(
    new Blob([typeof value === "string" ? value : new Uint8Array(value)], {
      type: type === "zip" ? "application/zip" : "text/plain;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "runoza-memory." + type;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function parseMemoryFile(name: string, data: string): Partial<Item>[] {
  if (data.length > 2000000) throw Error("FILE_SIZE");
  if (/\.(txt|md)$/i.test(name))
    return data
      .split(/\n\s*\n/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((text) => ({ text }));
  if (!/\.json$/i.test(name)) throw Error("FORMAT");
  const parsed = JSON.parse(data);
  if (!parsed?.format && Array.isArray(parsed?.memories)) {
    return parsed.memories.map((entry: unknown) => {
      const text =
        typeof entry === "string" ? entry : (entry as { text?: unknown })?.text;
      if (
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 4000 ||
        text.includes("\0")
      )
        throw Error("FORMAT");
      return { text: text.trim() };
    });
  }
  if (
    parsed.format !== "runoza-memory" ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.items)
  )
    throw Error("FORMAT");
  return parsed.items.map((row: unknown) =>
    portableMemory.parse(row),
  ) as Partial<Item>[];
}
export function MemoryPanel({ api, locale, project }: Props) {
  const t = memoryLabels(locale);
  const [tab, setTab] = useState<"records" | "review" | "summary" | "settings">(
      "records",
    ),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [cursor, page] = useState(0),
    [period, setPeriod] = useState("all"),
    [editing, edit] = useState<Partial<Item>>(),
    [detail, show] = useState<string>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, ask] = useState<{
      action: "clear" | "forget" | "reject" | "history" | "import";
      item?: Item;
      items?: Partial<Item>[];
      counts?: Record<
        "added" | "duplicate" | "conflict" | "review" | "skipped",
        number
      >;
    }>();
  const kinds = [
    "fact",
    "preference",
    "decision",
    "constraint",
    "task",
    "context",
  ] as const;
  const [kind, pickKind] = useState(""),
    [origin, pickOrigin] = useState("");
  const [paste, setPaste] = useState("");
  const audience = project ? t("team") : t("personal");
  const send = <T,>(action: string, input: object = {}, other: object = {}) =>
    api.request<T>("/memory", "POST", {
      action,
      input: { ...input, project_id: project },
      ...other,
    });
  async function preview(items: Partial<Item>[]) {
    if (
      !items.length ||
      items.length > 500 ||
      items.some(
        (x) =>
          typeof x.text !== "string" || !x.text.trim() || x.text.length > 4000,
      )
    )
      throw Error("FORMAT");
    const counts = await send<
      Record<"added" | "duplicate" | "conflict" | "review" | "skipped", number>
    >("preview", {}, { items });
    ask({ action: "import", items, counts });
  }
  const result = useQuery({
    queryKey: ["memory", project, tab, search, cursor, period, kind, origin],
    queryFn: () =>
      send<List>("list", {
        query: search,
        kind: kind || undefined,
        source_type: origin || undefined,
        period,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        cursor,
        limit: 12,
        status: tab === "review" ? "review" : "active",
      }),
    gcTime: 0,
    retry: false,
  });
  const data = result.data;
  async function run(fn: () => Promise<unknown>, refresh = true) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      if (refresh) {
        edit(undefined);
        ask(undefined);
        show(undefined);
        await result.refetch();
        setNotice(t("saved"));
      }
    } catch (e) {
      setError(
        e instanceof IdentityApiError && e.code === "VERSION_CONFLICT"
          ? t("conflict")
          : t("error"),
      );
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return result.isError ? (
      <Button onClick={() => void result.refetch()}>{t("error")}</Button>
    ) : (
      <Loader />
    );
  const write = data.role !== "viewer" && data.active,
    owner = data.role === "owner";
  const row = (item: Item) => (
    <Flex
      key={item.id}
      direction="column"
      gap="spacing-2"
      style={{
        borderBlockStart: "1px solid var(--g-color-line-generic)",
        paddingBlock: 12,
        overflowWrap: "anywhere",
      }}
    >
      <Flex alignItems="center" wrap="wrap" gap="spacing-2">
        {item.pinned && <Label theme="info">{t("pinned")}</Label>}
        {item.topic && <Text variant="subheader-1">{item.topic}</Text>}
        <Text variant="caption-2" color="secondary">
          {new Date(item.updated_at).toLocaleString(locale)} · v{item.version}
        </Text>
      </Flex>
      <div dir="auto" style={{ whiteSpace: "pre-wrap" }}>
        {item.text}
      </div>
      <Flex gap="spacing-1" wrap="wrap">
        {tab === "review" && write && (
          <>
            <Button
              view="action"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  send("accept", { id: item.id, version: item.version }),
                )
              }
            >
              {t("accept")}
            </Button>
            <Button onClick={() => ask({ action: "reject", item })}>
              {t("reject")}
            </Button>
          </>
        )}
        {write && <Button onClick={() => edit(item)}>{t("edit")}</Button>}
        {item.version > 1 && (
          <Button
            view="flat"
            onClick={() =>
              void run(async () => {
                const r = await send<Item>("read", { id: item.id });
                show(
                  [r, ...(r.versions ?? [])]
                    .map((v) => "v" + v.version + " · " + v.text)
                    .join("\n\n"),
                );
              }, false)
            }
          >
            {t("versions")}
          </Button>
        )}
        {item.target_id && (
          <Button
            onClick={() =>
              void run(
                async () =>
                  show((await send<Item>("read", { id: item.target_id })).text),
                false,
              )
            }
          >
            {t("records")}
          </Button>
        )}
        {[item.message_id, item.evidence_id].map(
          (id) =>
            id && (
              <Button
                key={id}
                view="flat"
                onClick={() =>
                  void run(
                    async () =>
                      show(
                        (await send<Item>("source", { message_id: id })).text,
                      ),
                    false,
                  )
                }
              >
                {t("source")}
              </Button>
            ),
        )}
        {data.role !== "viewer" && tab !== "review" && (
          <Button
            view="flat-danger"
            onClick={() => ask({ action: "forget", item })}
          >
            {t("forget")}
          </Button>
        )}
      </Flex>
    </Flex>
  );
  return (
    <Panel title={t("memory")} description={audience}>
      <Flex wrap="wrap" gap="spacing-2">
        {(["records", "review", "summary", "settings"] as const).map(
          (x) =>
            (x !== "review" || write) &&
            (x !== "settings" || owner) && (
              <Button
                key={x}
                selected={x === tab}
                onClick={() => {
                  setTab(x);
                  page(0);
                  setSearch("");
                  setQuery("");
                  setNotice("");
                }}
              >
                {t(x)}
                {x === "review" ? " · " + data.review : ""}
              </Button>
            ),
        )}
      </Flex>
      {error && <Alert theme="danger" message={error} />}
      {notice && <Text color="positive">{notice}</Text>}
      {!data.active && <Text>{t("disabled")}</Text>}
      {tab === "settings" ? (
        <>
          {data.privateProject && (
            <Checkbox
              checked={data.preferences}
              disabled={busy || !data.active}
              onUpdate={(v) =>
                void run(() => send("preferences", {}, { preferences: v }))
              }
            >
              {t("preferences")}
            </Checkbox>
          )}
          {(["enabled", "collect"] as const).map((k) => (
            <Checkbox
              checked={data[k]}
              key={k}
              disabled={
                busy || !data.active || (k === "collect" && !data.extract)
              }
              onUpdate={(v) =>
                void run(() => send("preferences", {}, { [k]: v }))
              }
            >
              {t(k === "enabled" ? "enable" : "collect")}
            </Checkbox>
          ))}
          <Flex gap="spacing-2" wrap="wrap">
            {(["zip", "json", "md"] as const).map((type) => (
              <Button
                key={type}
                onClick={() =>
                  void run(async () => {
                    const file = await send<List>("export");
                    download(
                      type === "zip"
                        ? writeMemoryArchive(file)
                        : type === "json"
                          ? JSON.stringify(file, null, 2)
                          : file.items.map((i) => i.text).join("\n\n"),
                      type,
                    );
                  }, false)
                }
              >
                {t("export")} · {type.toUpperCase()}
              </Button>
            ))}
            {data.collect && data.extract && (
              <Button onClick={() => ask({ action: "history" })}>
                {t("history")}
              </Button>
            )}
            <Button
              view="outlined-danger"
              onClick={() => ask({ action: "clear" })}
            >
              {t("clear")}
            </Button>
          </Flex>
          <label>
            {t("import")} · ZIP / JSON / Markdown / TXT
            <br />
            <input
              type="file"
              accept=".zip,.json,.md,.txt"
              disabled={!write || busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void run(async () => {
                  if (file.size > 8000000) throw Error("SIZE");
                  const items = /\.zip$/i.test(file.name)
                    ? parseMemoryFile(
                        "manifest.json",
                        readMemoryArchive(
                          new Uint8Array(await file.arrayBuffer()),
                          true,
                        ),
                      )
                    : parseMemoryFile(file.name, await file.text());
                  if (
                    !items.length ||
                    items.length > 500 ||
                    items.some(
                      (x) =>
                        typeof x.text !== "string" ||
                        !x.text.trim() ||
                        x.text.length > 4000,
                    )
                  )
                    throw Error("FORMAT");
                  await preview(items);
                }, false);
              }}
            />
          </label>
          <TextArea
            rows={4}
            value={paste}
            onUpdate={setPaste}
            placeholder={t("paste")}
          />
          <Button
            disabled={!write || busy || !paste.trim()}
            onClick={() =>
              void run(() => preview(parseMemoryFile("notes.md", paste)), false)
            }
          >
            {t("import")}
          </Button>
        </>
      ) : tab === "summary" ? (
        data.summary.length ? (
          data.summary.map((i) => (
            <div key={i.id} dir="auto">
              {i.text}
            </div>
          ))
        ) : (
          <Text color="secondary">{t("empty")}</Text>
        )
      ) : (
        <>
          <Flex gap="spacing-2" wrap="wrap" alignItems="center">
            <TextInput
              value={query}
              placeholder={t("search")}
              onUpdate={setQuery}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  page(0);
                  setSearch(query);
                }
              }}
              style={{ flex: "1 1 160px" }}
            />
            <Select
              aria-label={t("kind")}
              value={[kind || "any"]}
              options={[
                { value: "any", content: t("kind") },
                ...kinds.map((v) => ({ value: v, content: t(v) })),
              ]}
              onUpdate={([v]) => {
                page(0);
                pickKind(v === "any" ? "" : v);
              }}
            />
            <Select
              aria-label={t("source")}
              value={[origin || "any"]}
              options={[
                { value: "any", content: t("source") },
                ...(["manual", "agent", "import", "extracted"] as const).map(
                  (v) => ({ value: v, content: t(v) }),
                ),
              ]}
              onUpdate={([v]) => {
                page(0);
                pickOrigin(v === "any" ? "" : v);
              }}
            />
            <Select
              value={[period]}
              onUpdate={(v) => {
                page(0);
                setPeriod(v[0]);
              }}
              options={(
                [
                  "all",
                  "day",
                  "week",
                  "month",
                  "quarter",
                  "half_year",
                  "year",
                ] as const
              ).map((v) => ({ value: v, content: t(v) }))}
            />
            <Button
              onClick={() => {
                page(0);
                setSearch(query);
              }}
            >
              {t("search")}
            </Button>
            {write && tab === "records" && (
              <Button view="action" onClick={() => edit({ text: "" })}>
                {t("add")}
              </Button>
            )}
          </Flex>
          {data.items.length ? (
            data.items.map(row)
          ) : (
            <Text color="secondary">{t("empty")}</Text>
          )}
          <Flex gap="spacing-2">
            {cursor > 0 && (
              <Button onClick={() => page(Math.max(0, cursor - 12))}>
                {t("previous")}
              </Button>
            )}
            {data.next !== null && (
              <Button onClick={() => page(data.next!)}>{t("next")}</Button>
            )}
          </Flex>
        </>
      )}
      <Dialog
        open={Boolean(editing || pending || detail)}
        onOpenChange={(open) => {
          if (!open) {
            edit(undefined);
            ask(undefined);
            show(undefined);
          }
        }}
      >
        <Dialog.Header
          caption={
            (pending
              ? t(pending.action)
              : editing
                ? t(editing.id ? "edit" : "add")
                : t("memory")) +
            " · " +
            audience
          }
        />
        <Dialog.Body>
          <Flex
            direction="column"
            gap="spacing-3"
            style={{
              width: "min(440px, 70vw)",
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {editing && (
              <>
                <Select
                  aria-label={t("kind")}
                  value={[editing.kind ?? "fact"]}
                  options={kinds.map((v) => ({ value: v, content: t(v) }))}
                  onUpdate={([kind]) => edit({ ...editing, kind })}
                />
                <TextInput
                  value={editing.topic ?? ""}
                  onUpdate={(topic) => edit({ ...editing, topic })}
                  placeholder={t("topic")}
                />
                <TextArea
                  rows={6}
                  value={editing.text ?? ""}
                  onUpdate={(text) => edit({ ...editing, text })}
                  placeholder={t("records")}
                />
                <Checkbox
                  checked={editing.pinned ?? false}
                  onUpdate={(pinned) => edit({ ...editing, pinned })}
                >
                  {t("pin")}
                </Checkbox>
              </>
            )}
            {detail}
            {pending && (
              <>
                {pending.item?.text}
                {pending.items ? (
                  <>
                    <Text>
                      {t("records")} · {pending.items.length}
                    </Text>
                    {pending.counts &&
                      (
                        [
                          "added",
                          "duplicate",
                          "conflict",
                          "review",
                          "skipped",
                        ] as const
                      ).map((k) => (
                        <Text key={k}>
                          {t(k === "conflict" ? "conflicts" : k)} ·{" "}
                          {pending.counts![k]}
                        </Text>
                      ))}
                    {pending.items.slice(0, 5).map((i, n) => (
                      <div key={n}>{i.text}</div>
                    ))}
                  </>
                ) : (
                  t("warning")
                )}
              </>
            )}
            {error && <Text color="danger">{error}</Text>}
          </Flex>
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={t("cancel")}
          onClickButtonCancel={() => {
            edit(undefined);
            ask(undefined);
            show(undefined);
          }}
          textButtonApply={
            editing ? t("save") : pending ? t("confirm") : undefined
          }
          propsButtonApply={{
            loading: busy,
            disabled: Boolean(editing && !editing.text?.trim()),
          }}
          onClickButtonApply={() =>
            void run(async () => {
              if (editing) {
                const { id, text, topic, version, pinned, kind } = editing;
                await send(id ? "update" : "save", {
                  id,
                  text,
                  topic,
                  kind,
                  version,
                  pinned,
                });
              }
              if (pending)
                await send(
                  pending.action,
                  { id: pending.item?.id, version: pending.item?.version },
                  { confirm: true, items: pending.items },
                );
            })
          }
        />
      </Dialog>
    </Panel>
  );
}

type AdminState = {
  metrics?: {
    operation: Parameters<ReturnType<typeof memoryLabels>>[0];
    requests: string;
    failed: string;
    input_tokens: string;
    output_tokens: string;
    cached_tokens: string;
    estimated: string;
    elapsed_ms: string;
  }[];
  settings?: {
    config: MemoryConfig;
    revision: number;
    dimensions?: number;
    fault?: string;
  };
  ready: boolean;
  window: boolean;
  progress?: { total: number; indexed: number };
  stats: {
    requests: number;
    running: number;
    queued: number;
    failed: number;
    rejected: number;
    uncertain: number;
    vector: boolean;
  };
  providers: {
    id: string;
    name: string;
    url: string;
    models: string[];
    kind: string;
  }[];
};
export function MemoryAdmin({
  api,
  locale,
  system,
}: Props & { system: boolean }) {
  const t = memoryLabels(locale);
  const state = useQuery({
    queryKey: ["memory-admin"],
    queryFn: () => api.request<AdminState>("/admin/memory"),
    gcTime: 0,
  });
  const [config, set] = useState<MemoryConfig>({}),
    [tab, select] = useState<"models" | "processing" | "status">(
      system ? "models" : "status",
    ),
    [notice, tell] = useState(""),
    [busy, start] = useState(false),
    [revision, rev] = useState(1);
  const data = state.data;
  useEffect(() => {
    if (data) {
      set(data.settings?.config ?? {});
      rev(data.settings?.revision ?? 1);
    }
  }, [data?.settings?.revision]);
  if (!data) return state.isError ? <Text>{t("error")}</Text> : <Loader />;
  async function submit(action: string, operation?: string) {
    start(true);
    tell("");
    try {
      const response = await api.request<{ dimensions?: number }>(
        "/admin/memory",
        "PUT",
        { config, revision, action, operation },
      );
      tell(action === "test" ? "✓ " + (response.dimensions ?? "") : t("saved"));
      await state.refetch();
    } catch (e) {
      tell(e instanceof IdentityApiError ? e.code : t("error"));
    } finally {
      start(false);
    }
  }
  const controls = {
    concurrency: 1,
    daily: 0,
    perUser: 0,
    embeddingSize: 16,
    candidates: 8,
    rankGroup: 8,
    backgroundTimeoutSec: 30,
    rankTimeoutMs: 2400,
    queryTimeoutMs: 1800,
    batchSize: 0,
    batchWait: 10,
    start: 0,
    end: 0,
  };
  return (
    <Panel title={t("memory")}>
      {system && (
        <Flex gap="spacing-2" wrap="wrap">
          {(["models", "processing", "status"] as const).map((x) => (
            <Button key={x} selected={x === tab} onClick={() => select(x)}>
              {t(x)}
            </Button>
          ))}
        </Flex>
      )}
      {tab === "models" && (
        <>
          <Checkbox
            checked={config.internalOnly ?? false}
            onUpdate={(internalOnly) => set({ ...config, internalOnly })}
          >
            {t("internal")}
          </Checkbox>
          <Text variant="subheader-2">{t("trusted")}</Text>
          {data.providers
            .filter((p) => p.kind !== "openrouter")
            .map((p) => (
              <Checkbox
                key={p.id}
                checked={
                  config.internal?.some(
                    (i) => i.id === p.id && i.url === p.url,
                  ) ?? false
                }
                onUpdate={(value) =>
                  set({
                    ...config,
                    internal: [
                      ...(config.internal ?? []).filter((i) => i.id !== p.id),
                      ...(value ? [{ id: p.id, url: p.url }] : []),
                    ],
                  })
                }
              >
                {p.name} · {p.url}
              </Checkbox>
            ))}
          {(["extract", "summary", "embedding", "rerank"] as const).map((k) => {
            const ref = config[k],
              provider = data.providers.find((p) => p.id === ref?.id);
            return (
              <Flex key={k} direction="column" gap="spacing-2">
                <Text variant="subheader-2">{t(k)}</Text>
                <Flex wrap="wrap" gap="spacing-2">
                  <Select
                    value={[ref?.id ?? "none"]}
                    options={[
                      { value: "none", content: t("disabled") },
                      ...data.providers.map((p) => ({
                        value: p.id,
                        content: p.name,
                      })),
                    ]}
                    onUpdate={([id]) => {
                      const p = data.providers.find((p) => p.id === id);
                      set({
                        ...config,
                        [k]: p
                          ? { id, url: p.url, model: p.models[0] ?? "" }
                          : undefined,
                      });
                    }}
                  />
                  {ref && (
                    <>
                      {provider?.models.length ? (
                        <Select
                          filterable
                          value={[ref.model]}
                          options={provider.models.map((m) => ({
                            value: m,
                            content: m,
                          }))}
                          onUpdate={([model]) =>
                            set({ ...config, [k]: { ...ref, model } })
                          }
                        />
                      ) : null}
                      <TextInput
                        value={ref.model}
                        style={{ flex: "1 1 190px" }}
                        placeholder={t("models")}
                        onUpdate={(model) =>
                          set({ ...config, [k]: { ...ref, model } })
                        }
                      />
                      <Button
                        disabled={busy}
                        onClick={() => void submit("test", k)}
                      >
                        {t("test")}
                      </Button>
                    </>
                  )}
                </Flex>
                {ref && <Text color="secondary">{ref.url}</Text>}
                {ref && k !== "embedding" && (
                  <Flex direction="column" gap="spacing-2">
                    <Checkbox
                      checked={!!ref.promptJson}
                      onUpdate={(promptJson) =>
                        set({ ...config, [k]: { ...ref, promptJson } })
                      }
                    >
                      {t("promptJson")}
                    </Checkbox>
                    {provider?.kind !== "openrouter" && (
                      <Checkbox
                        checked={!!ref.disableThinking}
                        onUpdate={(disableThinking) =>
                          set({ ...config, [k]: { ...ref, disableThinking } })
                        }
                      >
                        {t("disableThinking")}
                      </Checkbox>
                    )}
                    <label>
                      {t("maxOutput")}
                      <TextInput
                        type="number"
                        value={String(ref.maxOutput ?? 1500)}
                        onUpdate={(v) =>
                          set({
                            ...config,
                            [k]: { ...ref, maxOutput: Number(v) },
                          })
                        }
                      />
                    </label>
                  </Flex>
                )}
              </Flex>
            );
          })}
        </>
      )}
      {tab === "processing" && (
        <>
          <Checkbox
            checked={config.paused ?? false}
            onUpdate={(paused) => set({ ...config, paused })}
          >
            {t("paused")}
          </Checkbox>
          <Alert theme="warning" message={t("retention")} />
          {Object.entries(controls).map(([field, initial]) => {
            const k = field as keyof typeof controls;
            return (
              <label key={k}>
                {t(k)}
                <TextInput
                  type="number"
                  value={String(config[k] ?? initial)}
                  onUpdate={(v) => set({ ...config, [k]: Number(v) })}
                />
              </label>
            );
          })}
          <label>
            {t("timezone")}
            <TextInput
              value={config.timezone ?? "UTC"}
              onUpdate={(timezone) => set({ ...config, timezone })}
            />
          </label>
          <Flex wrap="wrap" gap="spacing-2">
            {[1, 2, 3, 4, 5, 6, 0].map((day) => (
              <Checkbox
                key={day}
                checked={config.days?.includes(day) ?? true}
                onUpdate={(value) =>
                  set({
                    ...config,
                    days: [
                      ...(config.days ?? [0, 1, 2, 3, 4, 5, 6]).filter(
                        (d) => d !== day,
                      ),
                      ...(value ? [day] : []),
                    ],
                  })
                }
              >
                {new Intl.DateTimeFormat(locale, { weekday: "short" }).format(
                  new Date(2025, 5, 1 + day),
                )}
              </Checkbox>
            ))}
          </Flex>
        </>
      )}
      {tab === "status" ? (
        <>
          <Text variant="subheader-2">
            {data.ready ? "FTS + pgvector" : "FTS"} {data.settings?.dimensions}
          </Text>
          {data.progress && (
            <Text>
              {t("indexed")} · {data.progress.indexed} / {data.progress.total}
            </Text>
          )}
          {data.stats.rejected > 0 && (
            <Alert
              theme="warning"
              message={t("rejectedBatch") + " · " + data.stats.rejected}
            />
          )}
          {data.stats.uncertain > 0 && (
            <Alert
              theme="warning"
              message={t("uncertainBatch") + " · " + data.stats.uncertain}
            />
          )}
          {data.settings?.fault && (
            <Alert theme="warning" message={data.settings.fault} />
          )}
          <Flex gap="spacing-3" wrap="wrap">
            {(["queued", "running", "failed", "requests"] as const).map((k) => (
              <Label key={k}>
                {t(k)} · {data.stats[k]}
              </Label>
            ))}
          </Flex>
          <Flex gap="spacing-2" wrap="wrap">
            <Button onClick={() => void state.refetch()}>
              {t("status")} ↻
            </Button>
            {system &&
              (["run", "vector", "rebuild"] as const).map((k) => (
                <Button
                  key={k}
                  disabled={busy || (k === "vector" && data.stats.vector)}
                  onClick={() => void submit(k)}
                >
                  {t(k)}
                </Button>
              ))}
          </Flex>
          {Boolean(data.metrics?.length) && (
            <Flex direction="column" gap="spacing-2">
              <Text variant="subheader-1">{t("usage")}</Text>
              {data.metrics!.map((m) => (
                <Text key={m.operation}>
                  {t(m.operation)} · {m.requests} ({t("failed")} {m.failed}) ·{" "}
                  {Number(m.estimated) > 0 ? "≈ " : ""}
                  {m.input_tokens} / {m.output_tokens} / {m.cached_tokens} ·{" "}
                  {Math.round(Number(m.elapsed_ms) / Number(m.requests))}
                </Text>
              ))}
              {data.metrics!.some((m) => Number(m.estimated) > 0) && (
                <Text color="secondary">{t("estimate")}</Text>
              )}
            </Flex>
          )}
        </>
      ) : (
        <Button
          view="action"
          loading={busy}
          onClick={() => void submit("save")}
        >
          {t("save")}
        </Button>
      )}
      {notice && <div role="status">{notice}</div>}
    </Panel>
  );
}

export function SaveMessage({
  api,
  locale,
  project,
  id,
  text,
}: Props & { id: string; text: string }) {
  const t = memoryLabels(locale),
    [value, setValue] = useState<string>(),
    [error, setError] = useState(false),
    [saved, setSaved] = useState(false),
    [busy, start] = useState(false);
  return (
    <>
      <Button
        view="flat"
        size="s"
        disabled={!text || saved}
        onClick={() => setValue(text.slice(0, 4000))}
      >
        {saved ? t("saved") : t("memory")}
      </Button>
      <Dialog
        open={value !== undefined}
        onOpenChange={(open) => {
          if (!open) setValue(undefined);
        }}
      >
        <Dialog.Header
          caption={t("save") + " · " + (project ? t("team") : t("personal"))}
        />
        <Dialog.Body>
          <TextArea rows={6} value={value ?? ""} onUpdate={setValue} />
          {error && <Text color="danger">{t("error")}</Text>}
        </Dialog.Body>
        <Dialog.Footer
          textButtonCancel={t("cancel")}
          onClickButtonCancel={() => setValue(undefined)}
          textButtonApply={t("save")}
          propsButtonApply={{ loading: busy, disabled: !value?.trim() }}
          onClickButtonApply={() => {
            start(true);
            void api
              .request("/memory", "POST", {
                action: "save",
                input: { project_id: project, message_id: id, text: value },
              })
              .then(() => {
                setSaved(true);
                setValue(undefined);
              })
              .catch(() => setError(true))
              .finally(() => start(false));
          }}
        />
      </Dialog>
    </>
  );
}

export function MemoryReferences({
  api,
  locale,
  project,
  refs,
  readOnly,
}: Props & {
  readOnly: boolean;
  refs: { id: string; action: string; version: number }[];
}) {
  const t = memoryLabels(locale);
  const [item, select] = useState<Item>(),
    [error, fail] = useState(""),
    [edit, setEdit] = useState<string>(),
    [forget, confirm] = useState(false),
    [busy, start] = useState(false),
    [removed, hide] = useState<string[]>([]);
  const visible = [
    ...new Map(
      refs.filter((r) => !removed.includes(r.id)).map((ref) => [ref.id, ref]),
    ).values(),
  ];
  async function request(action: "read" | "update" | "forget", id: string) {
    start(true);
    fail("");
    try {
      const result = await api.request<Item>("/memory", "POST", {
        action,
        input: {
          project_id: project,
          id,
          ...(action === "read" ? {} : { version: item?.version }),
          ...(action === "update" ? { text: edit } : {}),
        },
      });
      if (action === "read") select(result);
      if (action === "forget") {
        select(undefined);
        hide([...removed, id]);
      }
      if (action === "update" && item)
        select({ ...item, version: result.version, text: edit! });
      setEdit(undefined);
      confirm(false);
    } catch (e) {
      fail(
        e instanceof IdentityApiError && e.code === "VERSION_CONFLICT"
          ? t("conflict")
          : t("error"),
      );
    } finally {
      start(false);
    }
  }
  if (!visible.length) return null;
  return (
    <details>
      <summary>
        {t("memory")} · {visible.length}
      </summary>
      <Flex gap="spacing-1" wrap="wrap">
        {visible.map((ref) => (
          <Button
            key={ref.id}
            view="flat"
            disabled={busy}
            onClick={() => void request("read", ref.id)}
          >
            {ref.action === "read" ? t("source") : t("saved")} ·{" "}
            {ref.id.slice(0, 6)}
          </Button>
        ))}
      </Flex>
      {item && (
        <Flex gap="spacing-2" direction="column">
          <Text color="secondary">
            {project ? t("team") : t("personal")} · v{item.version}
          </Text>
          {edit === undefined ? (
            <div
              dir="auto"
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {item.text}
            </div>
          ) : (
            <TextArea rows={4} value={edit} onUpdate={setEdit} />
          )}
          {!readOnly && (
            <Flex gap="spacing-1" wrap="wrap">
              {edit === undefined && !forget ? (
                <>
                  <Button view="flat" onClick={() => setEdit(item.text)}>
                    {t("edit")}
                  </Button>
                  <Button view="flat-danger" onClick={() => confirm(true)}>
                    {t("forget")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    onClick={() => {
                      confirm(false);
                      setEdit(undefined);
                    }}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    view={forget ? "outlined-danger" : "action"}
                    loading={busy}
                    disabled={!forget && !edit?.trim()}
                    onClick={() =>
                      void request(forget ? "forget" : "update", item.id)
                    }
                  >
                    {forget ? t("confirm") + " · " + t("forget") : t("save")}
                  </Button>
                </>
              )}
            </Flex>
          )}
        </Flex>
      )}
      {error && <Text color="danger">{error}</Text>}
    </details>
  );
}
