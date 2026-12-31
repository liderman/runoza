import { Chart, type ChartData } from "@gravity-ui/charts";
import { Table, useTable } from "@gravity-ui/table";
import type { ColumnDef } from "@gravity-ui/table/tanstack";
import {
  Button,
  Checkbox,
  Select,
  Text,
  TextInput,
  Slider,
  Flex,
  Disclosure,
} from "@gravity-ui/uikit";
import {
  useContext,
  useRef,
  useMemo,
  useState,
  Component,
  type ReactNode,
} from "react";
import { translate } from "@runoza/ui/language";
import { WidgetContext } from "./widget-context.tsx";
import type {
  WidgetRecord,
  WidgetPanel,
  WidgetSelection,
} from "@runoza/contracts";
type Row = NonNullable<WidgetPanel["rows"]>[number];
type Modifiers = Pick<MouseEvent, "shiftKey" | "metaKey" | "ctrlKey">;
type Datum = { index: number; row: Row };
import {
  filtered,
  display,
  type ViewState,
  type WidgetViews,
} from "@runoza/contracts";
export type { ViewState } from "@runoza/contracts";
export type Views = WidgetViews;
export { currentView, display } from "@runoza/contracts";
export class PanelBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}
function DataGrid({
  panel,
  values,
  selected,
  pick,
  sort,
  onSort,
}: {
  panel: WidgetPanel;
  values: Datum[];
  selected: number[];
  pick: (i: number, column?: number, event?: Modifiers) => void;
  sort?: number;
  onSort: (n: number) => void;
}) {
  const [limit, more] = useState(40);
  const { locale } = useContext(WidgetContext)!;
  const columns: ColumnDef<Datum>[] = panel.columns!.map((col, i) => ({
    id: String(i),
    header: () => (
      <Button
        view="flat"
        size="s"
        onClick={() =>
          onSort(sort === i + 1 ? -i - 1 : sort === -i - 1 ? 0 : i + 1)
        }
      >
        {col} {sort === i + 1 ? "↑" : sort === -i - 1 ? "↓" : ""}
      </Button>
    ),
    cell: ({ row: { original: r } }) => (
      <Button
        size="s"
        view={selected.includes(r.index) ? "normal" : "flat"}
        aria-pressed={selected.includes(r.index)}
        onClick={(e) => pick(r.index, i, e)}
      >
        {display(r.row[i])}
      </Button>
    ),
  }));
  const shown = useMemo(() => values.slice(0, limit), [values, limit]);
  const table = useTable({
    columns,
    data: shown,
    autoResetAll: false,
    getRowId: (r) => String(r.index),
  });
  return (
    <div className="widget-grid">
      <Table
        table={table}
        rowClassName={(row) =>
          row && selected.includes(row.original.index) ? "widget-highlight" : ""
        }
      />
      {limit < values.length && (
        <Button size="s" onClick={() => more(limit + 80)}>
          {translate(locale, "Show more")} · {limit}/{values.length}
        </Button>
      )}
    </div>
  );
}
function Plot({
  panel: p,
  data,
  pick,
  selected,
}: {
  panel: WidgetPanel;
  data: Datum[];
  pick: (i: number, column: number, event?: Modifiers) => void;
  selected: number[];
}) {
  const choose = useRef(pick);
  choose.current = pick;
  const config = useMemo(() => {
    const categories = data.map((r) => display(r.row[0]));
    const linear =
      p.type === "scatter" && data.every((r) => typeof r.row[0] === "number");
    const makePoint = (r: Datum, j: number, i: number) => ({
      x: linear ? r.row[0] : j,
      y: r.row[i],
      custom: { row: r.index, col: i },
      ...(selected.includes(r.index) ? { color: "#008577" } : {}),
    });
    const series =
      p.type === "pie"
        ? [
            {
              type: "pie",
              name: p.columns![1],
              innerRadius: "54%",
              data: data.map((r, j) => ({
                name: categories[j],
                value: r.row[1],
                ...(selected.includes(r.index) ? { color: "#008577" } : {}),
                custom: { row: r.index, col: 1 },
              })),
            },
          ]
        : p.columns!.slice(1).map((name, i) => ({
            type: p.type === "bar" ? "bar-x" : p.type,
            name,
            data: data.map((r, j) => makePoint(r, j, i + 1)),
            ...(p.type === "line" ? { marker: { enabled: true } } : {}),
          }));
    return {
      series: { data: series },
      ...(p.type !== "pie" && !linear
        ? { xAxis: { type: "category", categories } }
        : {}),
      legend: { enabled: p.type === "pie" || series.length > 1 },
      chart: {
        events: {
          click: ({
            point,
            event,
          }: {
            event?: Modifiers;
            point?: { custom?: { row: number; col: number } };
          }) => {
            if (point?.custom)
              choose.current(point.custom.row, point.custom.col, event);
          },
        },
      },
    } as ChartData;
  }, [p, data, selected.join(",")]);
  return (
    <div
      className="widget-plot"
      role="figure"
      aria-label={p.title ?? p.columns?.join(" · ")}
    >
      <Chart data={config} />
    </div>
  );
}
export function NativePanel({
  w,
  index,
  state,
  update,
  selection,
  select,
  ask,
}: {
  w: WidgetRecord;
  index: number;
  state: ViewState;
  update: (s: ViewState) => void;
  selection: WidgetSelection;
  select: (s: WidgetSelection) => void;
  ask?: (s: WidgetSelection, draft?: string) => void;
}) {
  const { locale } = useContext(WidgetContext)!;
  const t = (v: string) => translate(locale, v);
  const p = w.definition.panels![index],
    data = useMemo(() => filtered(p, state), [p, state.filters, state.sort]);
  const source = w.definition.panels?.[selection.panel ?? -1];
  const same = selection.panel === index;
  const linked = source && p.group && source.group === p.group;
  const selected = same
    ? (selection.rows ?? [])
    : linked
      ? data
          .filter((r) =>
            selection.rows?.some((i) => source.rows?.[i]?.[0] === r.row[0]),
          )
          .map((r) => r.index)
      : [];
  const make = (rows: number[], column?: number): WidgetSelection => ({
    key: w.key,
    panel: index,
    filters: state.filters,
    rows,
    columns: column === undefined ? undefined : [column],
  });
  const [multiple, setMultiple] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const anchor = useRef<number | undefined>(undefined);
  function pick(i: number, column?: number, event?: Modifiers) {
    const start =
      anchor.current !== undefined && selected.includes(anchor.current)
        ? anchor.current
        : selected[0];
    const from = data.findIndex((d) => d.index === start);
    const to = data.findIndex((d) => d.index === i);
    let next = [i];
    if (event?.shiftKey && from >= 0) {
      next = data
        .slice(Math.min(from, to), Math.max(from, to) + 1)
        .map((d) => d.index);
    } else if (multiple || event?.metaKey || event?.ctrlKey) {
      next = selected.includes(i)
        ? selected.filter((row) => row !== i)
        : [...selected, i];
    }
    setLimitHit(next.length > 100);
    if (next.length > 100) return;
    if (!event?.shiftKey || from < 0) anchor.current = i;
    select(next.length ? make(next, column) : { key: w.key });
  }
  const grid =
    p.columns && p.rows ? (
      <DataGrid
        panel={p}
        values={data}
        pick={pick}
        selected={selected}
        sort={state.sort}
        onSort={(sort) => update({ ...state, sort })}
      />
    ) : null;
  const values = Object.fromEntries(
    (p.fields ?? []).map((f) => [
      f.name,
      state.values?.[f.name] ??
        f.value ??
        (f.type === "checkbox"
          ? false
          : f.type === "slider"
            ? f.min!
            : f.type === "select"
              ? f.options![0]
              : ""),
    ]),
  );
  return (
    <div className="widget-panel">
      <Flex alignItems="center" wrap gap="spacing-2">
        {p.title && p.title !== w.title && (
          <Text variant="subheader-2">{p.title}</Text>
        )}
        {p.unit && <Text color="secondary">{p.unit}</Text>}
        {p.rows && p.rows.length > 1 && (
          <Select
            size="s"
            placeholder={t("Filter")}
            aria-label={t("Filter")}
            value={Object.entries(state.filters ?? {})
              .filter(([, v]) => v)
              .map(([k, v]) => k + ":" + v)}
            onUpdate={([v]) => {
              const filters = v
                ? { [v.slice(0, v.indexOf(":"))]: v.slice(v.indexOf(":") + 1) }
                : {};
              update({ ...state, filters });
              if (same) select({ key: w.key, panel: index, filters });
            }}
            hasClear
            filterable
            options={(p.filters?.length ? p.filters : [0]).flatMap((i) =>
              [...new Set(p.rows!.map((r) => display(r[i])))].map((v) => ({
                value: i + ":" + v,
                content: p.columns![i] + " · " + v,
              })),
            )}
          />
        )}
        {data.length > 1 && (
          <>
            <Button
              size="s"
              view={multiple ? "outlined" : "flat-secondary"}
              selected={multiple}
              aria-pressed={multiple}
              onClick={() => setMultiple(!multiple)}
            >
              {t("Select multiple")}
            </Button>
            <Button
              view="flat-secondary"
              size="s"
              disabled={data.length > 100}
              onClick={() => {
                anchor.current = data[0].index;
                setLimitHit(false);
                select(make(data.map((v) => v.index)));
              }}
            >
              {t("Select rows")} · {data.length}
            </Button>
            {limitHit && (
              <Text color="warning" role="status">
                {t("Select up to 100 rows.")}
              </Text>
            )}
          </>
        )}
      </Flex>
      {p.text && (
        <Text variant={p.type === "metric" ? "display-2" : "body-2"}>
          {p.text}
        </Text>
      )}
      {grid &&
        (p.type === "table" ? (
          grid
        ) : (
          <>
            <PanelBoundary
              fallback={<Text color="danger">{t("Widget unavailable")}</Text>}
            >
              <Plot panel={p} data={data} pick={pick} selected={selected} />
            </PanelBoundary>
            <Disclosure summary={t("View data")}>{grid}</Disclosure>
          </>
        ))}
      {p.fields && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask?.(
              { key: w.key, panel: index, values },
              p.action ?? t("Use the form values and show the result."),
            );
          }}
        >
          {p.fields.map((f) => {
            const value = values[f.name];
            const change = (v: string | boolean | number) =>
              update({ ...state, values: { ...state.values, [f.name]: v } });
            return (
              <div className="widget-field" key={f.name}>
                <Text>
                  {f.label} {f.type === "slider" ? value : ""}
                </Text>
                {f.type === "slider" ? (
                  <Slider
                    min={f.min}
                    max={f.max}
                    step={f.step ?? 1}
                    value={Number(value)}
                    onUpdate={(v) => change(Number(v))}
                    aria-label={f.label}
                  />
                ) : f.type === "select" ? (
                  <Select
                    aria-label={f.label}
                    value={[String(value)]}
                    options={f.options!.map((o) => ({ content: o, value: o }))}
                    onUpdate={([v]) => change(v)}
                  />
                ) : f.type === "checkbox" ? (
                  <Checkbox
                    checked={!!value}
                    onUpdate={change}
                    aria-label={f.label}
                  />
                ) : (
                  <TextInput
                    type={f.type}
                    value={String(value)}
                    onUpdate={(v) =>
                      change(f.type === "number" && v !== "" ? Number(v) : v)
                    }
                    controlProps={{
                      "aria-label": f.label,
                      min: f.min,
                      max: f.max,
                      step: f.step ?? "any",
                      maxLength: 1000,
                      required: f.required,
                    }}
                  />
                )}
              </div>
            );
          })}
          <Button type="submit" view="action" disabled={!ask}>
            {p.action ?? t("Add to question")}
          </Button>{" "}
          <Text color="secondary" variant="caption-2">
            {t("Review the draft, then press Send.")}
          </Text>
        </form>
      )}
    </div>
  );
}
