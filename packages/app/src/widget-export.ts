import {
  sheetText,
  standaloneWidget,
  widgetMarkdown,
  type WidgetRecord,
} from "@runoza/contracts";
import { currentView, type Views } from "./widget-panels.tsx";
import { saveDownload } from "./workspace-download.ts";
import type { Capture } from "./widget-frame.tsx";

function exportSvg(el: SVGSVGElement) {
  const copy = el.cloneNode(true) as SVGSVGElement;
  const computed = (src: Element, target: Element) => {
    const style = getComputedStyle(src);
    for (const key of [
      "color",
      "fill",
      "stroke",
      "stroke-width",
      "font-family",
      "font-size",
      "font-weight",
      "opacity",
      "text-anchor",
      "dominant-baseline",
      "visibility",
      "display",
    ]) {
      (target as SVGElement).style.setProperty(
        key,
        style.getPropertyValue(key),
      );
    }
  };
  const nodes = el.querySelectorAll("*");
  copy.querySelectorAll("*").forEach((e, i) => computed(nodes[i], e));
  const rect = el.getBoundingClientRect();
  copy.setAttribute("width", String(rect.width));
  copy.setAttribute("height", String(rect.height));
  return new XMLSerializer().serializeToString(copy);
}
async function picture(host: HTMLElement, capture: Capture) {
  const plots = [
    ...host.querySelectorAll<SVGSVGElement>(".widget-plot svg"),
  ].filter((s) => s.clientWidth > 80 && s.clientHeight > 50);
  if (plots.length === 1) return exportSvg(plots[0]);
  if (plots.length) {
    let y = 0;
    const children = plots.map((p) => {
      const out =
        '<g transform="translate(0 ' + y + ')">' + exportSvg(p) + "</g>";
      y += p.clientHeight;
      return out;
    });
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      Math.max(...plots.map((p) => p.clientWidth)) +
      '" height="' +
      y +
      '">' +
      children.join("") +
      "</svg>"
    );
  }
  const frame = host.querySelector("iframe");
  const content = frame
    ? await capture.current?.()
    : new XMLSerializer().serializeToString(
        host.querySelector(".widget-body")!,
      );
  if (!content) throw Error("No content");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    (frame ?? host).clientWidth +
    '" height="' +
    (frame ? frame.clientHeight : host.scrollHeight) +
    '"><foreignObject width="100%" height="100%">' +
    content +
    "</foreignObject></svg>"
  );
}
async function raster(svg: string, rect?: number[]) {
  const src = new Image();
  src.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await src.decode();
  if (!src.width || !src.height || src.width * src.height > 8000000)
    throw Error("Size limit");
  const canvas = document.createElement("canvas");
  const [x, y, width, height] = rect ?? [0, 0, 1, 1];
  canvas.width = Math.ceil(src.width * width) * 2;
  canvas.height = Math.ceil(src.height * height) * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.drawImage(src, -src.width * x, -src.height * y);
  const bytes = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  if (!bytes.some((v, i) => i % 4 === 3 && v > 0)) throw Error("Empty image");
  return new Promise<Blob>((ok, no) =>
    canvas.toBlob((b) => (b ? ok(b) : no(Error("Empty image")))),
  );
}
export async function cropSelection(
  host: HTMLElement,
  capture: Capture,
  rect: number[],
) {
  return raster(await picture(host, capture), rect);
}
export async function exportView(
  kind: string,
  record: WidgetRecord,
  views: Views,
  host: HTMLElement,
  capture: Capture,
) {
  const name =
    record.title.replace(/[^\p{L}\p{N} -]/gu, "_").slice(0, 80) +
    "-v" +
    record.version;
  const spec = currentView(record, views);
  const markdown = widgetMarkdown(spec, record.version);
  const sheets = spec.panels?.filter((p) => p.columns && p.rows) ?? [];
  if (kind === "copy") return navigator.clipboard.writeText(markdown);
  if (kind === "rich") {
    const html = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = record.title;
    html.append(heading, record.summary);
    for (const p of spec.panels ?? []) {
      const title = document.createElement("p");
      title.textContent = [p.title, p.unit, p.text].filter(Boolean).join(" · ");
      html.append(title);
      if (!p.columns) continue;
      const table = document.createElement("table");
      for (const r of [p.columns, ...(p.rows ?? [])]) {
        const tr = table.insertRow();
        for (const v of r) tr.insertCell().textContent = String(v ?? "—");
      }
      html.append(table);
    }
    return navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html.outerHTML], { type: "text/html" }),
        "text/plain": new Blob([markdown], { type: "text/plain" }),
      }),
    ]);
  }
  if (kind === "tsv")
    return navigator.clipboard.writeText(
      sheets.map((p) => sheetText([p.columns!, ...p.rows!])).join("\r\n\r\n"),
    );
  if (kind === "html")
    return saveDownload(
      name + ".html",
      new Blob([standaloneWidget(spec)], { type: "text/html" }),
    );
  if (kind === "csv")
    return saveDownload(
      name + ".csv",
      new Blob(
        [
          "\ufeff" +
            sheets
              .map((p) => sheetText([p.columns!, ...p.rows!], true))
              .join("\r\n\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
    );
  if (kind === "svg")
    return saveDownload(
      name + ".svg",
      new Blob([await picture(host, capture)], { type: "image/svg+xml" }),
    );
  const png = picture(host, capture).then(raster);
  if (kind === "clipboard")
    return navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  return saveDownload(name + ".png", await png);
}
