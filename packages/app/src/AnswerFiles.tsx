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
function errorMessage(ru: boolean, e: unknown) {
  if (e instanceof Error && e.message === "FILE_CONFLICT")
    return ru
      ? "Файл изменился. Текущую версию можно скачать из рабочей папки."
      : "The file changed. Download the current version from the workspace.";
  return ru
    ? "Файл недоступен. Проверьте рабочую папку и подключение устройства."
    : "File unavailable. Check the workspace and device connection.";
}
type View = { location: Location; message: ChatMessage; ru: boolean };
function Preview({
  location,
  file,
  alt,
  ru,
}: {
  location: Location;
  file: Result;
  alt: string;
  ru: boolean;
}) {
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
  return (
    <span ref={ref} className="answer-image">
      {failed ? (
        ru ? (
          "Предпросмотр недоступен"
        ) : (
          "Preview unavailable"
        )
      ) : url || src ? (
        <img
          loading="lazy"
          src={url ? url + "?inline=1" : src}
          alt={alt}
          onError={() => setFailed(true)}
        />
      ) : (
        alt
      )}
    </span>
  );
}
const marker = "#runoza-image-";
// Let the Markdown parser distinguish images from examples in code and escaped
// text. The renderer never issues an image request to a model-provided URL.
const transform: ComponentProps<typeof MarkdownRenderer>["transformOptions"] = {
  html: false,
  plugins: [
    (md) => {
      md.renderer.rules.image = (tokens, index) => {
        const token = tokens[index]!,
          raw = token.attrGet("src") ?? "";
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
  const { text, location, message, ru, onCitation } =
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
  const handle = (event: MouseEvent<HTMLElement>) => {
    const a =
      event.target instanceof Element ? event.target.closest("a") : null;
    const href = a?.getAttribute("href") ?? "";
    const path = localPath(
      href.startsWith(marker) ? href.slice(marker.length) : href,
    );
    if (!path) {
      onCitation(event);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setError("");
    void download(location, path, match(message, path)).catch((e) =>
      setError(errorMessage(ru, e)),
    );
  };
  return (
    <div
      ref={wrapper}
      data-citation-message={message.id}
      onClickCapture={handle}
    >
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
              location={location}
              file={file}
              alt={anchor.firstElementChild?.textContent || keyOf(file)}
              ru={ru}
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
  ru,
  latest,
}: View & { latest: Map<string, string> }) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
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
      setError(errorMessage(ru, e));
    } finally {
      setBusy("");
    }
  };
  return (
    <Flex className="answer-files" direction="column" gap="spacing-2">
      {[...groups].map(([path, versions]) => {
        const file = versions[0]!;
        const old = latest.get(path) !== message.id;
        const version = old
          ? ru
            ? "Предыдущий ответ"
            : "Earlier response"
          : ru
            ? "Последняя версия"
            : "Latest version";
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
                  ru={ru}
                />
              )}
            <Flex gap="spacing-2" alignItems="center" wrap="wrap">
              <Button
                className="answer-download"
                view="outlined"
                loading={busy === path}
                disabled={Boolean(busy)}
                title={path}
                onClick={() => void get(file)}
              >
                {ru ? "Скачать" : "Download"} · {path}
              </Button>
              <Text variant="caption-2" color="secondary">
                {version} · {Math.ceil(file.size / 1024)} {ru ? "КиБ" : "KiB"}
              </Text>
            </Flex>
            {versions.length > 1 && (
              <Disclosure
                summary={
                  (ru ? "Предыдущие версии" : "Previous versions") +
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
                      onClick={() => void get(v)}
                    >
                      {(ru ? "Версия " : "Version ") +
                        (versions.length - i - 1)}{" "}
                      · {Math.ceil(v.size / 1024)} {ru ? "КиБ" : "KiB"}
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
