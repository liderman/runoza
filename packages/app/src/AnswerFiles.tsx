import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { markdownOptions } from "./markdown.ts";
import { isHtml, useHtmlPreview } from "./HtmlPreview.tsx";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
} from "react";
import { MarkdownRenderer, type TMessageContent } from "@gravity-ui/aikit";
import {
  Alert,
  Button,
  Disclosure,
  Dialog,
  Flex,
  Portal,
  Text,
} from "@gravity-ui/uikit";
import type {
  ChatMessage,
  FileView,
  WorkspaceArtifact,
} from "@runoza/contracts";
import {
  saveDownload,
  workspaceBlob,
  type Location,
} from "./workspace-download.ts";

type Result = FileView | WorkspaceArtifact;
const keyOf = (f: Result) => ("name" in f ? f.path || f.name : f.path);
const imageType = (path: string) => /\.(?:png|jpe?g|gif|webp)$/i.test(path);
export function resultGroups(message: ChatMessage) {
  const files = new Map<string, Result[]>();
  for (const item of [
    ...(message.attachments ?? []),
    ...(message.artifacts ?? []),
  ]) {
    if ("status" in item && item.status !== "ready") continue;
    const key = keyOf(item);
    const earlier = files.get(key) ?? [];
    files.set(key, [
      item,
      ...earlier.filter((f) => !f.sha256 || f.sha256 !== item.sha256),
    ]);
  }
  return files;
}
export function localPath(raw: string) {
  try {
    const path = decodeURIComponent(raw.split(/[?#]/)[0]!).replace(
      /^sandbox:\/mnt\/data\/|^\/mnt\/data\/|^\/workspace\/|^\.\//,
      "",
    );
    if (
      path.length > 512 ||
      /^[a-z][a-z\d+.-]*:|[\\\u0000-\u001f]/i.test(path) ||
      path.split("/").some((part) => !part || part === "." || part === "..")
    )
      return;
    return path;
  } catch {
    return;
  }
}
function match(message: ChatMessage, path: string) {
  const groups = resultGroups(message);
  const exact = groups.get(path)?.[0];
  if (exact) return exact;
  const matches = [...groups].filter(([key]) => key.split("/").at(-1) === path);
  return matches.length === 1 ? matches[0]![1][0] : undefined;
}
function savedLink(location: Location, path: string, file?: Result) {
  if (file && "id" in file)
    return location.api.url("/files/" + file.id + "/content");
  if (!file && path.startsWith("runoza-files/"))
    return location.api.url(
      "/conversations/" +
        location.conversationId +
        "/agent-file?path=" +
        encodeURIComponent(path),
    );
}
async function download(location: Location, path: string, file?: Result) {
  const url = savedLink(location, path, file);
  if (url) {
    const link = document.createElement("a");
    link.href = url;
    link.download = path.split("/").at(-1)!;
    link.click();
    return;
  }
  const actual = file ? keyOf(file) : path;
  saveDownload(
    actual,
    await workspaceBlob(
      location,
      actual,
      file && "desktopId" in file ? file : undefined,
    ),
  );
}
function htmlSource(
  location: Location,
  path: string,
  file: Result | undefined,
  downloadFile: () => void,
) {
  return {
    path,
    download: downloadFile,
    async load() {
      const url = savedLink(location, path, file);
      if (!url)
        return workspaceBlob(
          location,
          file ? keyOf(file) : path,
          file && "desktopId" in file ? file : undefined,
        );
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) throw Error("FILE_UNAVAILABLE");
      return response.blob();
    },
  };
}
export function ChatAttachment({
  location,
  file,
  locale,
}: {
  location: Location;
  file: FileView;
  locale: Language;
}) {
  const [error, setError] = useState("");
  const preview = useHtmlPreview(location, locale, setError);
  const source = htmlSource(
    location,
    file.name,
    file,
    () => void download(location, file.name, file),
  );
  return isHtml(file.name) ? (
    <>
      <Button
        size="s"
        onClick={() => void preview.open(source)}
        onContextMenu={(event) => preview.show(event, source)}
      >
        {file.name}
      </Button>
      {preview.menu}
      {error && <Alert theme="warning" message={error} />}
    </>
  ) : (
    <Button size="s" href={savedLink(location, file.name, file)}>
      {file.name}
    </Button>
  );
}
function errorMessage(locale: Language, e: unknown) {
  if (e instanceof Error && e.message === "FILE_CONFLICT")
    return locale === "ru"
      ? "Файл изменился. Текущую версию можно скачать из рабочей папки."
      : translate(
          locale,
          "The file changed. Download the current version from the workspace.",
        );
  return locale === "ru"
    ? "Файл недоступен. Проверьте рабочую папку и подключение устройства."
    : translate(
        locale,
        "File unavailable. Check the workspace and device connection.",
      );
}
type View = { location: Location; message: ChatMessage; locale: Language };
function Preview({
  location,
  file,
  alt,
  inline = false,
  locale,
}: {
  location: Location;
  file: Result;
  alt: string;
  inline?: boolean;
  locale: Language;
}) {
  const [open, setOpen] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const path = keyOf(file);
  const url = savedLink(location, path, file);
  const { api, conversationId, desktopId } = location;
  const hash = file.sha256;
  useEffect(() => {
    if (url || "id" in file) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const load = async () => {
      try {
        const blob = await workspaceBlob(
          { api, conversationId, desktopId },
          path,
          file,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const type = path
          .split(".")
          .at(-1)!
          .toLowerCase()
          .replace(/^jpg$/, "jpeg");
        objectUrl = URL.createObjectURL(
          blob.slice(0, blob.size, "image/" + type),
        );
        setSrc(objectUrl);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer?.disconnect();
              void load();
            }
          });
    if (observer && ref.current) observer.observe(ref.current);
    else void load();
    return () => {
      controller.abort();
      observer?.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, api, conversationId, desktopId, path, hash]);
  const source = url ? url + "?inline=1" : src;
  const image = source && (
    <img
      loading="lazy"
      src={source}
      alt={alt}
      onError={() => setFailed(true)}
    />
  );
  return (
    <span ref={ref} className="answer-image">
      {failed ? (
        locale === "ru" ? (
          "Предпросмотр недоступен"
        ) : (
          translate(locale, "Preview unavailable")
        )
      ) : image ? (
        inline ? (
          <span onClick={() => setOpen(true)}>{image}</span>
        ) : (
          <Button
            className="answer-image-button"
            view="flat"
            onClick={() => setOpen(true)}
            aria-label={
              (locale === "ru"
                ? "Увеличить · "
                : translate(locale, "Enlarge · ")) + alt
            }
          >
            {image}
          </Button>
        )
      ) : (
        alt
      )}
      {open && source && (
        <Dialog
          open
          onOpenChange={setOpen}
          className="answer-preview"
          aria-label={alt}
          contentOverflow="auto"
        >
          <Dialog.Body>
            <img className="answer-preview-full" src={source} alt={alt} />
            {saveError && <Alert theme="warning" message={saveError} />}
          </Dialog.Body>
          <Dialog.Footer
            textButtonCancel={
              locale === "ru" ? "Закрыть" : translate(locale, "Close")
            }
            textButtonApply={
              locale === "ru"
                ? "Сохранить изображение"
                : translate(locale, "Save image")
            }
            onClickButtonCancel={() => setOpen(false)}
            onClickButtonApply={() => {
              setSaveError("");
              void download(location, path, file).catch((e) =>
                setSaveError(errorMessage(locale, e)),
              );
            }}
          />
        </Dialog>
      )}
    </span>
  );
}
const marker = "#runoza-image-";
// Let the Markdown parser distinguish images from examples in code and escaped
// text. The renderer never issues an image request to a model-provided URL.
const transform: ComponentProps<typeof MarkdownRenderer>["transformOptions"] = {
  ...markdownOptions,
  plugins: [
    (md) => {
      md.renderer.rules.image = (tokens, index) => {
        const token = tokens[index]!,
          raw = String(token.attrGet("src") ?? "");
        const path = localPath(raw);
        const label = md.utils.escapeHtml(
          token.children?.map((child) => child.content).join("") ||
            token.content ||
            path ||
            "Image",
        );
        if (!path)
          return /^https?:\/\//i.test(raw)
            ? '<a rel="noopener noreferrer" target="_blank" href="' +
                md.utils.escapeHtml(raw) +
                '">' +
                label +
                "</a>"
            : label;
        return (
          '<a href="' +
          marker +
          encodeURIComponent(path) +
          '"><span>' +
          label +
          "</span></a>"
        );
      };
    },
  ],
};
export type AnswerPart = TMessageContent<
  "runoza-answer",
  View & { text: string; onCitation: (event: MouseEvent<HTMLElement>) => void }
>;
export function AnswerText({ part }: { part: TMessageContent }) {
  const { text, location, message, locale, onCitation } =
    part.data as AnswerPart["data"];
  const wrapper = useRef<HTMLDivElement>(null);
  const [images, setImages] = useState<HTMLAnchorElement[]>([]);
  const [error, setError] = useState("");
  useLayoutEffect(() => {
    const anchors = Array.from(
      wrapper.current!.querySelectorAll<HTMLAnchorElement>(
        'a[href^="' + marker + '"]',
      ),
    );
    setImages(anchors);
  }, [text]);
  const htmlPreview = useHtmlPreview(location, locale, setError);
  const handle = (event: MouseEvent<HTMLElement>) => {
    if (
      !(event.target instanceof Element) ||
      !wrapper.current?.contains(event.target)
    )
      return;
    const context = event.type === "contextmenu";
    const a = event.target.closest("a");
    const href = a?.getAttribute("href") ?? "";
    const path = localPath(
      href.startsWith(marker) ? href.slice(marker.length) : href,
    );
    if (!path) {
      if (!context) onCitation(event);
      return;
    }
    const file = match(message, path);
    const save = () =>
      void download(location, path, file).catch((e) =>
        setError(errorMessage(locale, e)),
      );
    if (context) {
      if (isHtml(path))
        htmlPreview.show(event, htmlSource(location, path, file, save));
      return;
    }
    event.preventDefault();
    if (href.startsWith(marker) && a?.querySelector(".answer-image img")) {
      // Keyboard activation targets the Markdown anchor, pointer activation the image.
      if (event.target === a) a.querySelector("img")?.click();
      return;
    }
    event.stopPropagation();
    setError("");
    if (isHtml(path))
      void htmlPreview.open(htmlSource(location, path, file, save));
    else save();
  };
  return (
    <div
      ref={wrapper}
      dir="auto"
      data-citation-message={message.id}
      onClickCapture={handle}
      onContextMenuCapture={handle}
    >
      {htmlPreview.menu}
      <MarkdownRenderer
        content={text}
        transformOptions={transform}
        openLinksInNewTab
      />
      {images.map((anchor, i) => {
        const path = localPath(
          anchor.getAttribute("href")!.slice(marker.length),
        );
        const file = path && match(message, path);
        if (!file || !imageType(keyOf(file)) || file.size > 32 * 1024 * 1024)
          return null;
        return (
          <Portal container={anchor} key={i}>
            <Preview
              key={file.sha256}
              inline
              location={location}
              file={file}
              alt={anchor.firstElementChild?.textContent || keyOf(file)}
              locale={locale}
            />
          </Portal>
        );
      })}
      {error && <Alert theme="warning" message={error} />}
    </div>
  );
}
export function AnswerFiles({
  location,
  message,
  locale,
  latest,
}: View & { latest: Map<string, string> }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const htmlPreview = useHtmlPreview(location, locale, setError);
  const groups = resultGroups(message);
  if (!groups.size) return null;
  // A reply may embed just one of several results. Keep every other preview.
  const embedded = new Set<Result>();
  for (const image of message.content.matchAll(
    /!\[[^\]\n]*\]\(\s*<?([^\s)>]+)/g,
  )) {
    const path = localPath(image[1]);
    const file = path && match(message, path);
    if (file) embedded.add(file);
  }
  const get = async (file: Result) => {
    setError("");
    setBusy(keyOf(file));
    try {
      await download(location, keyOf(file), file);
    } catch (e) {
      setError(errorMessage(locale, e));
    } finally {
      setBusy("");
    }
  };
  function fileActions(file: Result) {
    const path = keyOf(file);
    const save = () => void get(file);
    if (!isHtml(path)) return { onClick: save };
    const source = htmlSource(location, path, file, save);
    return {
      onClick: () => void htmlPreview.open(source),
      onContextMenu: (event: MouseEvent) => htmlPreview.show(event, source),
    };
  }
  return (
    <Flex className="answer-files" direction="column" gap="spacing-2">
      {htmlPreview.menu}
      {[...groups].map(([path, versions]) => {
        const file = versions[0]!;
        const old = latest.get(path) !== message.id;
        const version = old
          ? locale === "ru"
            ? "Предыдущий ответ"
            : translate(locale, "Earlier response")
          : locale === "ru"
            ? "Последняя версия"
            : translate(locale, "Latest version");
        return (
          <Flex direction="column" key={path} gap="spacing-1">
            {imageType(path) &&
              !embedded.has(file) &&
              file.size <= 32 * 1024 * 1024 && (
                <Preview
                  key={file.sha256}
                  file={file}
                  alt={path}
                  location={location}
                  locale={locale}
                />
              )}
            <Flex gap="spacing-2" alignItems="center" wrap="wrap">
              <Button
                className="answer-download"
                view="outlined"
                loading={busy === path}
                disabled={Boolean(busy)}
                title={path}
                {...fileActions(file)}
              >
                {isHtml(path)
                  ? locale === "ru"
                    ? "Открыть"
                    : translate(locale, "Open")
                  : locale === "ru"
                    ? "Скачать"
                    : translate(locale, "Download")}{" "}
                · {path}
              </Button>
              <Text variant="caption-2" color="secondary">
                {version} · {Math.ceil(file.size / 1024)}{" "}
                {locale === "ru" ? "КиБ" : translate(locale, "KiB")}
              </Text>
            </Flex>
            {versions.length > 1 && (
              <Disclosure
                summary={
                  (locale === "ru"
                    ? "Предыдущие версии"
                    : translate(locale, "Previous versions")) +
                  " · " +
                  (versions.length - 1)
                }
              >
                <Flex gap="spacing-1" wrap="wrap">
                  {versions.slice(1).map((v, i) => (
                    <Button
                      key={"id" in v ? v.id : i}
                      disabled={Boolean(busy)}
                      size="s"
                      {...fileActions(v)}
                    >
                      {(locale === "ru"
                        ? "Версия "
                        : translate(locale, "Version ")) +
                        (versions.length - i - 1)}{" "}
                      · {Math.ceil(v.size / 1024)}{" "}
                      {locale === "ru" ? "КиБ" : translate(locale, "KiB")}
                    </Button>
                  ))}
                </Flex>
              </Disclosure>
            )}
          </Flex>
        );
      })}
      {error && <Alert theme="warning" message={error} />}
    </Flex>
  );
}
