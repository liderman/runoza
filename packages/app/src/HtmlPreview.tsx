import { Menu, MenuDivider, MenuItem } from "@gravity-ui/uikit";
import { useState, type MouseEvent } from "react";
import type { Location } from "./workspace-download.ts";

export const isHtml = (path: string) => /\.html?$/i.test(path);
type DocumentSource = {
  path: string;
  load: () => Promise<Blob>;
  download: () => void;
  edit?: () => void;
};
export function useHtmlPreview(
  location: Location,
  ru: boolean,
  onError: (message: string) => void,
) {
  const [context, setContext] = useState<{
    source: DocumentSource;
    x: number;
    y: number;
  }>();
  const preview = window.runozaDesktop?.browser?.previewHtml;
  const embedded = !!preview && !location.readOnly;
  async function open(source: DocumentSource, external = !embedded) {
    onError("");
    // Reserve the tab during the click, before the asynchronous file read.
    const tab = window.runozaDesktop
      ? null
      : window.open("about:blank", "_blank");
    try {
      if (!preview && !tab) throw Error("NO_PREVIEW");
      if (tab) tab.opener = null;
      const blob = await source.load();
      if (blob.size > 16 * 1024 * 1024) throw Error("TOO_LARGE");
      const html = await blob.text();
      if (preview) await preview(location.conversationId, html, external);
      else if (tab && !tab.closed) {
        // Never navigate the application origin to model-authored HTML.
        const doc = tab.document;
        doc.title = source.path;
        const frame = doc.createElement("iframe");
        frame.title = source.path;
        frame.setAttribute("sandbox", "");
        frame.referrerPolicy = "no-referrer";
        frame.style.cssText =
          "position:fixed;inset:0;border:0;width:100%;height:100%";
        frame.srcdoc =
          `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">` +
          html;
        doc.body.replaceChildren(frame);
      }
    } catch (error) {
      tab?.close();
      onError(
        error instanceof Error && error.message === "TOO_LARGE"
          ? ru
            ? "Для просмотра файлов больше 16 МиБ скачайте файл."
            : "Download files larger than 16 MiB to view them."
          : ru
            ? "Не удалось открыть HTML. Проверьте доступ к файлу и разрешение на открытие вкладок."
            : "Could not open HTML. Check file access and allow new tabs.",
      );
    }
  }
  function show(event: MouseEvent, source: DocumentSource) {
    event.preventDefault();
    event.stopPropagation();
    setContext({ source, x: event.clientX, y: event.clientY });
  }
  const menu = context && (
    <Menu
      open
      onOpenChange={(value) => {
        if (!value) setContext(undefined);
      }}
      trigger={{
        getBoundingClientRect: () => new DOMRect(context.x, context.y, 0, 0),
      }}
    >
      {embedded && (
        <MenuItem onClick={() => void open(context.source, false)}>
          {ru ? "Открыть во встроенном браузере" : "Open in embedded browser"}
        </MenuItem>
      )}
      <MenuItem onClick={() => void open(context.source, true)}>
        {preview
          ? ru
            ? "Открыть в системном браузере"
            : "Open in system browser"
          : ru
            ? "Открыть в новой вкладке"
            : "Open in new tab"}
      </MenuItem>
      {context.source.edit && (
        <MenuItem onClick={context.source.edit}>
          {ru ? "Открыть в редакторе" : "Open in editor"}
        </MenuItem>
      )}
      <MenuDivider />
      <MenuItem onClick={context.source.download}>
        {ru ? "Скачать" : "Download"}
      </MenuItem>
    </Menu>
  );
  return { open, show, menu };
}
