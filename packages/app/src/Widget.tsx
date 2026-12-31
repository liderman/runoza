import { useContext, useRef, useState, useEffect } from "react";
import {
  HelpMark,
  Portal,
  Button,
  Flex,
  Icon,
  Text,
  Loader,
  TextArea,
  Select,
} from "@gravity-ui/uikit";
import { Comment, Copy } from "@gravity-ui/icons";
import type {
  WidgetRecord,
  WidgetComment,
  WidgetMeta,
  WidgetSelection,
} from "@runoza/contracts";
import { resolveSelection } from "@runoza/contracts";
import { translate } from "@runoza/ui/language";
import { widgetReferenceLabel } from "./widget-messages.ts";
import { WidgetContext } from "./widget-context.tsx";
import { NativePanel, PanelBoundary, type Views } from "./widget-panels.tsx";
import { WidgetFrame, type Capture } from "./widget-frame.tsx";
import { exportView, cropSelection } from "./widget-export.ts";
type Payload = {
  record: WidgetRecord;
  comments: WidgetComment[];
  state: Views;
};
function labelFor(record: WidgetRecord, s: WidgetSelection) {
  try {
    return widgetReferenceLabel(resolveSelection(record, s));
  } catch {
    return record.title;
  }
}
export default function Widget({
  meta,
  help,
  expand,
  collapse,
}: {
  meta: WidgetMeta;
  help: HTMLElement | null;
  expand: () => void;
  collapse: () => void;
}) {
  const { api, id, locale, add, readOnly, attach } = useContext(WidgetContext)!;
  const t = (s: string) => translate(locale, s);
  const path = "/conversations/" + id + "/widgets/" + meta.key;
  const [data, setData] = useState<Payload>(),
    [selection, select] = useState<WidgetSelection>({ key: meta.key }),
    [views, setViews] = useState<Views>({});
  const [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [failure, fail] = useState(""),
    [retry, reload] = useState(0);
  const [comments, open] = useState(false),
    [body, write] = useState(""),
    [parent, reply] = useState<string>(),
    [saving, save] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    capture = useRef<Capture>({}),
    updates = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    let active = true;
    setError("");
    api
      .request<Payload>(path, "GET")
      .then((p) => {
        if (!active) return;
        setData(p);
        setViews(p.state);
      })
      .catch(() => {
        if (active) setError(t("Widget unavailable"));
      });
    return () => {
      active = false;
    };
  }, [path, retry, meta.created]);
  useEffect(() => {
    if (!comments || saving) return;
    let active = true;
    const refresh = setInterval(() => {
      if (!document.hidden)
        void api
          .request<Payload>(path, "GET")
          .then((p) => {
            if (active) setData(p);
          })
          .catch(() => {
            if (active) setError(t("Widget unavailable"));
          });
    }, 10000);
    return () => {
      active = false;
      clearInterval(refresh);
    };
  }, [comments, path, saving]);
  const [area, preview] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    preview(undefined);
    let active = true,
      url = "";
    if (meta.external || !selection.region || selection.note || !host.current)
      return;
    void cropSelection(host.current, capture.current, selection.region)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          preview({ blob, url });
        }
      })
      .catch(() => {
        if (active) setError(t("Export failed. Try another format."));
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [selection]);
  const liveNote = useRef("");
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) return;
    const flush = () => {
      dirty.current = false;
      updates.current = updates.current
        .then(() => api.request(path + "/state", "POST", { state: views }))
        .catch(() => setError(t("Changes could not be saved")));
    };
    const timer = setTimeout(flush, 450);
    return () => clearTimeout(timer);
  }, [views, path]);
  const last = useRef(views);
  last.current = views;
  useEffect(
    () => () => {
      if (dirty.current)
        void updates.current
          .then(() =>
            api.request(path + "/state", "POST", { state: last.current }),
          )
          .catch(() => {});
    },
    [path],
  );
  if (!data)
    return error ? (
      <Button view="flat" onClick={() => reload(retry + 1)}>
        {error} · {t("Retry")}
      </Button>
    ) : (
      <Loader size="s" />
    );
  const w = data.record,
    def = w.definition;
  function update(index: number, state: Views[number]) {
    dirty.current = true;
    setViews((old) => {
      const next: Views = { ...old, [index]: state };
      const p = def.panels?.[index];
      if (p?.group && state.filters !== old[index]?.filters)
        def.panels?.forEach((q, j) => {
          if (
            index !== j &&
            q.group === p.group &&
            q.columns?.[0] === p.columns?.[0] &&
            Object.keys(state.filters ?? {}).every((k) => k === "0")
          )
            next[j] = { ...old[j], filters: state.filters };
        });
      return next;
    });
  }
  function ask(s: WidgetSelection, draft?: string, live = false) {
    let label: string;
    try {
      label = widgetReferenceLabel(resolveSelection(w, s));
    } catch {
      setError(t("Choose a smaller selection"));
      return;
    }
    add?.(
      { label, input: s, version: w.version, family: w.family, live },
      draft,
    );
    if (!live) collapse();
  }
  async function comment(input: object) {
    if (saving) return;
    save(true);
    setError("");
    try {
      await api.request(path + "/comments", "POST", input);
      if ("body" in input) {
        write("");
        reply(undefined);
      }
      setData(await api.request<Payload>(path, "GET"));
    } catch {
      setError(t("Changes could not be saved"));
    } finally {
      save(false);
    }
  }
  async function run(kind: string) {
    setError("");
    setStatus("");
    try {
      await exportView(kind, w, views, host.current!, capture.current);
      setStatus(
        t(["csv", "png", "svg", "html"].includes(kind) ? "Saved" : "Copied"),
      );
    } catch {
      setError(t("Export failed. Try another format."));
    }
  }
  const table = def.panels?.some((p) => p.rows);
  const form = def.panels?.some((p) => p.type === "form");
  const formOnly =
    form && def.panels?.every((p) => p.type === "form" || p.type === "text");
  const options = [
    ["copy", "Copy current view"],
    ["rich", "Copy formatted"],
    ...(!w.external
      ? [
          ["clipboard", "Copy image"],
          ["png", "PNG"],
          ...(!formOnly ? [["html", "HTML"]] : []),
        ]
      : []),
    ...(table
      ? [
          ["csv", "CSV"],
          ["tsv", "Copy for spreadsheet"],
        ]
      : []),
    ...(def.panels?.some((p) => p.rows && p.type !== "table")
      ? [["svg", "SVG"]]
      : []),
  ];
  const modified =
    !w.external &&
    Object.values(views).some(
      (v) =>
        v.sort || Object.keys(v.filters ?? {}).length || v.values || v.controls,
    );
  const prompt = t(
    "Publish this version as a private artifact and return its link.",
  );
  return (
    <div ref={host} className="widget-content">
      {help && (
        <Portal container={help}>
          <HelpMark aria-label={t("Widget help")}>
            <div className="widget-help-content">
              {table && (
                <div>
                  {t(
                    "Click a point or cell. Use Ctrl or ⌘ to toggle individual rows, Shift for a range, or Select multiple on touch screens. Then choose Ask about this.",
                  )}
                </div>
              )}
              {form && (
                <div>
                  {t(
                    "The form prepares a message. Check the values and press Send. Publish the result instead of the form, since artifacts cannot ask the agent.",
                  )}
                </div>
              )}
              {def.html && !w.external && (
                <div>
                  {t(
                    "Changing a slider, checkbox or list adds a removable preview to your draft. Select an element or area for a more specific question.",
                  )}
                </div>
              )}
              {!formOnly && (
                <div>
                  {w.external
                    ? t("Publish only the summary as a private artifact.")
                    : t(
                        "Original version uses this revision’s defaults. Publish current view applies your filters, sort order and supported controls to the copy.",
                      )}
                </div>
              )}
            </div>
          </HelpMark>
        </Portal>
      )}
      <div className="widget-body">
        {def.panels?.map((p, i) => (
          <PanelBoundary
            key={i}
            fallback={
              <Text color="danger">
                {p.title} · {t("Widget unavailable")}
              </Text>
            }
          >
            <NativePanel
              w={w}
              index={i}
              state={views[i] ?? {}}
              update={(s) => update(i, s)}
              selection={selection}
              select={select}
              ask={add ? ask : undefined}
            />
          </PanelBoundary>
        ))}
        {def.html && (
          <WidgetFrame
            record={w}
            select={select}
            expand={expand}
            failure={fail}
            state={views[0] ?? {}}
            update={(s) => update(0, s)}
            onPreview={(note, changed) => {
              liveNote.current = note;
              if (changed && note && add)
                ask({ key: w.key, note }, undefined, true);
            }}
            capture={capture.current}
          />
        )}
        {def.source && (
          <Text variant="caption-2" color="secondary">
            {def.source}
          </Text>
        )}
      </div>
      {failure && (
        <Flex gap="spacing-1" wrap>
          <Text color="warning">
            {t("Widget unavailable")} · {failure}
          </Text>
          <Button
            size="s"
            disabled={!add}
            onClick={() =>
              ask({ key: w.key, note: failure }, t("Fix this widget."))
            }
          >
            {t("Ask to fix")}
          </Button>
        </Flex>
      )}
      {Object.keys(selection).length > 1 && (
        <Flex
          gap="spacing-1"
          alignItems="center"
          wrap
          className="widget-selection"
        >
          <Text>
            <bdi>{labelFor(w, selection)}</bdi>
          </Text>
          {area && (
            <>
              <img
                alt={t("Select area")}
                src={area.url}
                style={{ maxWidth: "100%", maxHeight: 135 }}
              />
              <Button
                size="s"
                disabled={!attach || !add}
                onClick={() => {
                  attach?.(
                    new File([area.blob], "selection.png", {
                      type: "image/png",
                    }),
                  );
                  ask(selection);
                }}
              >
                {t("Attach screenshot")}
              </Button>
            </>
          )}
          <Button size="s" view="flat" onClick={() => select({ key: w.key })}>
            {t("Clear")}
          </Button>
        </Flex>
      )}
      <Flex gap="spacing-1" alignItems="center" wrap className="widget-actions">
        <Button
          size="s"
          view="normal"
          disabled={!add}
          onClick={() =>
            ask(
              def.html &&
                liveNote.current &&
                !selection.note &&
                !selection.region
                ? { ...selection, note: liveNote.current }
                : selection,
            )
          }
        >
          {t("Ask about this")}
        </Button>
        <Button
          view={comments ? "outlined" : "flat"}
          size="s"
          title={t("Comments")}
          aria-label={t("Comments")}
          onClick={() => open(!comments)}
        >
          <Icon data={Comment} />
          {data.comments.length || null}
        </Button>
        <Button
          view="flat"
          size="s"
          title={t("Copy current view")}
          aria-label={t("Copy current view")}
          onClick={() => void run("copy")}
        >
          <Icon data={Copy} />
        </Button>
        <Select
          size="s"
          view="clear"
          value={[]}
          placeholder={t("Export")}
          aria-label={t("Export")}
          options={options.map(([value, label]) => ({
            value,
            content: t(label),
          }))}
          onUpdate={([v]) => void run(v)}
        />
        {!formOnly &&
          (modified ? (
            <Select
              size="s"
              view="clear"
              value={[]}
              placeholder={t("Publish as artifact")}
              aria-label={t("Publish as artifact")}
              disabled={!add}
              options={[
                { value: "original", content: t("Original version") },
                { value: "view", content: t("Publish current view") },
              ]}
              onUpdate={([v]) =>
                ask(
                  v === "view"
                    ? {
                        key: w.key,
                        view: views,
                        note: [
                          t("Publish current view"),
                          ...Object.entries(views).flatMap(([i, state]) => {
                            const p = def.panels?.[+i];
                            return [
                              ...Object.entries(state.filters ?? {}).map(
                                ([k, v]) => p?.columns?.[+k] + " = " + v,
                              ),
                              ...Object.entries(state.values ?? {}).map(
                                ([k, v]) =>
                                  (p?.fields?.find((f) => f.name === k)
                                    ?.label ?? k) +
                                  " = " +
                                  v,
                              ),
                              ...(state.controls ?? []).map(String),
                            ];
                          }),
                        ]
                          .join(" · ")
                          .slice(0, 800),
                      }
                    : { key: w.key },
                  prompt,
                )
              }
            />
          ) : (
            <Button
              size="s"
              view="flat"
              disabled={!add}
              onClick={() =>
                ask(
                  { key: w.key },
                  w.external
                    ? t("Publish only the summary as a private artifact.")
                    : prompt,
                )
              }
            >
              {t("Publish as artifact")}
            </Button>
          ))}
        <Text color="secondary" variant="caption-2" aria-live="polite">
          {status}
        </Text>
      </Flex>
      {error && (
        <Text color="danger" role="alert">
          {error}
        </Text>
      )}
      {comments && (
        <div className="widget-discussion">
          <Text variant="subheader-2">{t("Comments")}</Text>
          <Text color="secondary" variant="body-1">
            {t(
              "Anyone with access to this chat can read comments. Owners and editors can reply. Only Add to question shares a thread with the agent.",
            )}
          </Text>
          {data.comments
            .filter((c) => !c.parent)
            .map((c) => (
              <div key={c.id} className="widget-thread">
                <Button
                  view="flat"
                  size="s"
                  onClick={() => select(c.selection)}
                >
                  {labelFor(w, c.selection)}
                </Button>
                {[c, ...data.comments.filter((r) => r.parent === c.id)].map(
                  (r) => (
                    <div key={r.id}>
                      <Text color="secondary" variant="caption-2">
                        {r.author} ·{" "}
                        {new Date(r.created).toLocaleString(locale)}
                      </Text>
                      <div dir="auto">{r.body}</div>
                    </div>
                  ),
                )}
                <Flex gap="spacing-1" wrap>
                  <Button
                    view="flat"
                    size="s"
                    disabled={readOnly || saving}
                    onClick={() => reply(c.id)}
                  >
                    {t("Reply")}
                  </Button>
                  <Button
                    view="flat"
                    size="s"
                    disabled={readOnly || saving}
                    onClick={() =>
                      void comment({ parent: c.id, resolved: !c.resolved })
                    }
                  >
                    {t(c.resolved ? "Reopen" : "Resolve")}
                  </Button>
                  <Button
                    view="flat"
                    size="s"
                    disabled={!add}
                    onClick={() =>
                      ask({
                        ...c.selection,
                        note: [
                          c.selection.note,
                          ...data.comments
                            .filter((r) => r.id === c.id || r.parent === c.id)
                            .map((r) => r.body),
                        ]
                          .filter(Boolean)
                          .join("\n")
                          .slice(0, 3000),
                      })
                    }
                  >
                    {t("Add to question")}
                  </Button>
                </Flex>
              </div>
            ))}
          {!readOnly && (
            <>
              {parent && (
                <Flex gap="spacing-1" wrap alignItems="center">
                  <Text color="secondary">
                    <bdi>
                      {data.comments
                        .find((c) => c.id === parent)
                        ?.body.slice(0, 120)}
                    </bdi>
                  </Text>
                  <Button
                    size="s"
                    view="flat"
                    disabled={saving}
                    onClick={() => reply(undefined)}
                  >
                    {t("Cancel")} · {t("Reply")}
                  </Button>
                </Flex>
              )}
              <TextArea
                minRows={2}
                disabled={saving}
                placeholder={t(
                  "Leave a note for yourself or your project team",
                )}
                value={body}
                controlProps={{ maxLength: 3000 }}
                onUpdate={write}
              />
              <Button
                size="s"
                disabled={!body.trim() || saving}
                onClick={() => void comment({ body, parent, selection })}
              >
                {t(parent ? "Reply" : "Add a comment")}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
