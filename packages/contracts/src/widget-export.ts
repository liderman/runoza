import type { WidgetRecord, ViewState, WidgetViews } from "./widgets.ts";
export const display = (v: unknown) => String(v ?? "—");
export function filtered(panel: WidgetPanel, state: ViewState = {}) {
  const values = (panel.rows ?? [])
    .map((row, index) => ({ row, index }))
    .filter(({ row }) =>
      Object.entries(state.filters ?? {}).every(
        ([i, v]) => !v || display(row[+i]) === v,
      ),
    );
  if (state.sort) {
    const i = Math.abs(state.sort) - 1;
    values.sort(
      (a, b) =>
        Math.sign(state.sort!) *
        display(a.row[i]).localeCompare(display(b.row[i]), undefined, {
          numeric: true,
        }),
    );
  }
  return values;
}
export function currentView(w: WidgetRecord, views: WidgetViews) {
  const controls = views[0]?.controls;
  const html =
    w.definition.html && controls?.length
      ? w.definition.html +
        '<script>window.addEventListener("load",()=>{const values=' +
        JSON.stringify(controls).replaceAll("<", "\\u003c") +
        ';document.querySelectorAll("input[type=range],input[type=checkbox],select").forEach((el,i)=>{if(values[i]===undefined)return;if(el.type==="checkbox")el.checked=!!values[i];else el.value=values[i];for(const event of ["input","change"])el.dispatchEvent(new Event(event,{bubbles:true}))})})</script>'
      : w.definition.html;
  return {
    ...w.definition,
    html,
    panels: w.definition.panels?.map((p, i) => {
      const state = views[i];
      if (!state) return p;
      const filters = Object.entries(state.filters ?? {})
        .filter(([, v]) => v)
        .map(([k, v]) => p.columns?.[+k] + " = " + v);
      return {
        ...p,
        title: [p.title, ...filters].filter(Boolean).join(" · "),
        rows: p.rows ? filtered(p, state).map((x) => x.row) : undefined,
        fields: p.fields?.map((f) => ({
          ...f,
          value: state.values?.[f.name] ?? f.value,
        })),
      };
    }),
  };
}

import type { WidgetSpec, WidgetPanel } from "./widgets.ts";
const esc = (x: unknown) =>
  String(x ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
function chart(p: WidgetPanel) {
  if (!p.rows || !p.columns || p.type === "table" || !p.rows.length) return "";
  const data = p.rows;
  const numeric = data.flatMap((r) =>
    r.slice(1).filter((v): v is number => typeof v === "number"),
  );
  const top = Math.max(0, ...numeric),
    bottom = Math.min(0, ...numeric);
  const y = (n: number) => 220 - (200 * (n - bottom)) / (top - bottom || 1);
  const step = 690 / data.length;
  const scatter =
    p.type === "scatter" && data.every((r) => typeof r[0] === "number");
  const first = Math.min(...data.map((r) => Number(r[0]))),
    last = Math.max(...data.map((r) => Number(r[0])));
  const x = (i: number) =>
    scatter
      ? 55 + (670 * (Number(data[i][0]) - first)) / (last - first || 1)
      : 45 + (i + 0.5) * step;
  const color = (i: number) => "hsl(" + ((175 + i * 47) % 360) + " 62% 42%)";
  const title = (i: number, c: number) =>
    "<title>" +
    [data[i][0], p.columns![c], data[i][c], p.unit]
      .filter((v) => v !== undefined)
      .map(esc)
      .join(" · ") +
    "</title>";
  let body = "";
  if (p.type === "pie") {
    const total = data.reduce((sum, row) => sum + Number(row[1] ?? 0), 0);
    let start = 0;
    if (total)
      for (const [i, row] of data.entries()) {
        const percent = (Number(row[1] ?? 0) * 100) / total;
        body +=
          '<circle data-index="' +
          i +
          '" cx="360" cy="128" r="80" fill="none" stroke="' +
          color(i) +
          '" stroke-width="58" pathLength="100" stroke-dasharray="' +
          percent +
          " " +
          (100 - percent) +
          '" stroke-dashoffset="' +
          -start +
          '">' +
          title(i, 1) +
          "</circle>";
        start += percent;
      }
  } else {
    body =
      '<path d="M45 ' + y(0) + 'H735" stroke="currentColor" opacity=".3"/>';
    const count = p.columns.length - 1;
    for (const [i, row] of data.entries()) {
      if (i % Math.ceil(data.length / 10) === 0)
        body +=
          '<text x="' +
          x(i) +
          '" y="243" text-anchor="middle" fill="currentColor">' +
          esc(display(row[0]).slice(0, 10)) +
          "</text>";
      for (let c = 1; c <= count; c++) {
        const value = row[c];
        if (typeof value !== "number") continue;
        const attrs = ' data-index="' + i + '" fill="' + color(c) + '"';
        if (p.type === "bar") {
          const width = (step * 0.76) / count;
          body +=
            "<rect" +
            attrs +
            ' rx="2" x="' +
            (x(i) - step * 0.38 + width * (c - 1)) +
            '" width="' +
            width +
            '" y="' +
            Math.min(y(value), y(0)) +
            '" height="' +
            Math.max(0.5, Math.abs(y(value) - y(0))) +
            '">' +
            title(i, c) +
            "</rect>";
        } else {
          const prev = data[i - 1]?.[c];
          if (typeof prev === "number" && p.type !== "scatter") {
            const path =
              "M" + x(i - 1) + " " + y(prev) + "L" + x(i) + " " + y(value);
            body +=
              '<path d="' +
              path +
              '" stroke="' +
              color(c) +
              '" stroke-width="2"/>';
            if (p.type === "area")
              body +=
                '<path d="' +
                path +
                "V" +
                y(0) +
                "H" +
                x(i - 1) +
                'Z" fill="' +
                color(c) +
                '" opacity=".16"/>';
          }
          body +=
            "<circle" +
            attrs +
            ' cx="' +
            x(i) +
            '" cy="' +
            y(value) +
            '" r="4">' +
            title(i, c) +
            "</circle>";
        }
      }
    }
    for (const v of new Set([top, 0, bottom]))
      body +=
        '<text x="0" y="' +
        (y(v) + 4) +
        '" fill="currentColor">' +
        esc(v) +
        "</text>";
  }
  return (
    '<svg viewBox="0 0 760 260" role="img" aria-label="' +
    esc(p.title ?? p.columns.join(" · ")) +
    '">' +
    body +
    "</svg>"
  );
}
function renderPanel(p: WidgetPanel) {
  // A standalone artifact has no chat agent. Render mixed reports with their
  // inputs as a snapshot so readers cannot edit numbers without recalculation.
  const controls = p.fields?.length
    ? "<dl>" +
      p.fields
        .map((f) => {
          const value =
            f.value ??
            (f.type === "checkbox"
              ? false
              : f.type === "slider"
                ? f.min
                : (f.options?.[0] ?? ""));
          return "<dt>" + esc(f.label) + "</dt><dd>" + esc(value) + "</dd>";
        })
        .join("") +
      "</dl>"
    : "";
  const data = p.rows ?? [];
  const table = p.columns
    ? '<div class="scroll"><table><thead><tr>' +
      p.columns.map((h) => "<th>" + esc(h) + "</th>").join("") +
      "</tr></thead><tbody>" +
      data
        .map(
          (r, i) =>
            '<tr tabindex="0" data-index="' +
            i +
            '">' +
            r.map((v) => "<td>" + esc(v) + "</td>").join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table></div>"
    : "";
  return (
    "<section>" +
    (p.title ? "<h2>" + esc(p.title) + "</h2>" : "") +
    (p.unit ? "<small>" + esc(p.unit) + "</small>" : "") +
    (p.text ? "<p>" + esc(p.text) + "</p>" : "") +
    controls +
    chart(p) +
    table +
    "</section>"
  );
}
export function standaloneWidget(w: WidgetSpec) {
  const head =
    '<!doctype html><html dir="auto"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    esc(w.title) +
    "</title>";
  if (w.html)
    return /<(?:!doctype|html)\b/i.test(w.html)
      ? w.html
      : head + "</head><body>" + w.html + "</body></html>";
  return (
    head +
    "<style>body{color-scheme:light dark;color:CanvasText;background:Canvas;font:16px/1.5 system-ui;margin:auto;max-width:60rem;padding:4vw}section{border:1px solid #8886;border-radius:1rem;margin:1rem auto;padding:1rem}.scroll{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:start;padding:.65rem;border-bottom:1px solid #8884}label{display:block;margin-block:.6rem}svg{width:100%;font-size:12px}[data-index]{cursor:pointer}.chosen{background:#00857726;stroke:#008577}tr:hover{background:#8882}small{opacity:.8}</style></head><body><h1>" +
    esc(w.title) +
    "</h1><p>" +
    esc(w.summary) +
    "</p>" +
    (w.panels ?? []).map(renderPanel).join("") +
    (w.source ? "<small>" + esc(w.source) + "</small>" : "") +
    '<script>for(const section of document.querySelectorAll("section")){function pick(e){const target=e.target.closest("[data-index]");if(!target)return;for(const item of section.querySelectorAll("[data-index]"))item.classList.toggle("chosen",item.dataset.index===target.dataset.index)}section.addEventListener("click",pick);section.addEventListener("keydown",e=>{if(e.key==="Enter")pick(e)})}</script></body></html>'
  );
}
