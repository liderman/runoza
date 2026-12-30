import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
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
  locale: Language,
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
          ? locale === "ru"
            ? "Для просмотра файлов больше 16 МиБ скачайте файл."
            : translate(
                locale,
                "Download files larger than 16 MiB to view them.",
              )
          : locale === "ru"
            ? "Не удалось открыть HTML. Проверьте доступ к файлу и разрешение на открытие вкладок."
            : translate(
                locale,
                "Could not open HTML. Check file access and allow new tabs.",
              ),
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
          {locale === "ru"
            ? "Открыть во встроенном браузере"
            : translate(locale, "Open in embedded browser")}
        </MenuItem>
      )}
      <MenuItem onClick={() => void open(context.source, true)}>
        {preview
          ? locale === "ru"
            ? "Открыть в системном браузере"
            : translate(locale, "Open in system browser")
          : locale === "ru"
            ? "Открыть в новой вкладке"
            : translate(locale, "Open in new tab")}
      </MenuItem>
      {context.source.edit && (
        <MenuItem onClick={context.source.edit}>
          {locale === "ru"
            ? "Открыть в редакторе"
            : translate(locale, "Open in editor")}
        </MenuItem>
      )}
      <MenuDivider />
      <MenuItem onClick={context.source.download}>
        {locale === "ru" ? "Скачать" : translate(locale, "Download")}
      </MenuItem>
    </Menu>
  );
  return { open, show, menu };
}
