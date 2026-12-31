import { useContext, useEffect, useRef, useState } from "react";
import type { WidgetRecord, WidgetSelection } from "@runoza/contracts";
import { Button, Flex, Text, useThemeValue } from "@gravity-ui/uikit";
import { translate } from "@runoza/ui/language";
import { WidgetContext } from "./widget-context.tsx";
import type { ViewState } from "./widget-panels.tsx";

export type Capture = { current?: () => Promise<string> };
type Props = {
  record: WidgetRecord;
  select: (s: WidgetSelection) => void;
  state: ViewState;
  update: (s: ViewState) => void;
  capture: Capture;
  onPreview: (note: string, changed: boolean) => void;
  failure: (v: string) => void;
  expand: () => void;
};
function pointer(e: React.PointerEvent<HTMLDivElement>): [number, number] {
  const box = e.currentTarget.getBoundingClientRect();
  return [
    Math.max(0, Math.min(box.width, e.clientX - box.left)),
    Math.max(0, Math.min(box.height, e.clientY - box.top)),
  ];
}
export function WidgetFrame(props: Props) {
  const { api, locale } = useContext(WidgetContext)!;
  const { record: w } = props;
  const theme = useThemeValue() === "dark" ? "dark" : "light";
  const updateContext = useRef<() => void>(() => {});
  const context = useRef<{ theme: "light" | "dark"; locale: string }>({
    theme,
    locale,
  });
  context.current = { theme, locale };
  useEffect(() => updateContext.current(), [theme, locale]);
  const t = (s: string) => translate(locale, s);
  const latest = useRef(props);
  latest.current = props;
  const node = useRef<HTMLIFrameElement>(null),
    port = useRef<MessagePort | null>(null);
  const [height, setHeight] = useState(280),
    [picking, pick] = useState<"element" | "area" | null>(null),
    [drag, setDrag] = useState<number[]>(),
    [paused, pause] = useState(false),
    [ready, setReady] = useState(false);
  const [suggestion, suggest] = useState("");
  const cleanup = useRef(() => {});
  const surface = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [asleep, sleep] = useState(false);
  useEffect(() => {
    const target = surface.current;
    if (!target || paused || !window.IntersectionObserver) return;
    let timer: ReturnType<typeof setTimeout>;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.isIntersecting) sleep(false);
        else
          timer = setTimeout(() => {
            if (target.contains(document.activeElement)) return;
            cleanup.current();
            setReady(false);
            pick(null);
            setDrag(undefined);
            sleep(true);
          }, 45000);
      },
      { rootMargin: "800px" },
    );
    observer.observe(target);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [paused]);
  useEffect(() => {
    setDrag(undefined);
    if (picking) overlay.current?.focus({ preventScroll: true });
  }, [picking]);
  useEffect(() => () => cleanup.current(), []);
  function mount() {
    // document.close() fires a second iframe load. Never replace the established port.
    const win = node.current?.contentWindow;
    if (!win || port.current) return;
    let active = true;
    const { port1, port2 } = new MessageChannel();
    port.current = port1;
    const timer = setTimeout(() => {
      if (active) latest.current.failure("Timeout");
    }, 8000);
    let close = () => {};
    cleanup.current = () => {
      clearTimeout(timer);
      active = false;
      port1.close();
      port.current = null;
      latest.current.capture.current = undefined;
      updateContext.current = () => {};
      close();
    };
    let resolve: ((v: string) => void) | undefined;
    props.capture.current = () =>
      new Promise<string>((done, reject) => {
        const timeout = setTimeout(() => reject(Error("Timeout")), 3000);
        resolve = (v) => {
          clearTimeout(timeout);
          done(v);
        };
        port1.postMessage({ type: "snapshot" });
      });
    const size = (n: number) => {
      if (Number.isFinite(n)) setHeight(Math.max(80, Math.min(n, 1000)));
    };
    port1.onmessage = ({ data: { type, payload: v } }) => {
      if (!active) return;
      if (type === "ready") {
        clearTimeout(timer);
        setReady(true);
      }
      if (type === "height") size(v);
      if (type === "error" || type === "blocked")
        latest.current.failure(String(v).slice(0, 240));
      if (type === "ask" && typeof v === "string") suggest(v.slice(0, 2000));
      if (
        type === "select" &&
        typeof v.note === "string" &&
        Array.isArray(v.region) &&
        v.region.length === 4 &&
        v.region.every(
          (x: unknown) => typeof x === "number" && x >= 0 && x <= 1,
        )
      ) {
        pick(null);
        latest.current.select({ key: w.key, note: v.note, region: v.region });
      }
      if (
        type === "controls" &&
        Array.isArray(v) &&
        v.length <= 40 &&
        v.every(
          (x) =>
            typeof x === "boolean" ||
            (typeof x === "string" && x.length <= 128),
        )
      )
        latest.current.update({ controls: v });
      if (
        type === "preview" &&
        !w.external &&
        typeof v?.note === "string" &&
        v.note.length <= 720
      )
        latest.current.onPreview(v.note, v.changed === true);
      if (type === "snapshot" && typeof v === "string") resolve?.(v);
    };
    win.postMessage("runoza:mount", "*", [port2]);
    const start = () => {
      if (active)
        port1.postMessage({
          html: w.definition.html,
          controls: latest.current.state.controls,
        });
    };
    const app = w.definition.app;
    if (!app) {
      start();
      return;
    }
    void import("@modelcontextprotocol/ext-apps/app-bridge")
      .then(async ({ AppBridge, PostMessageTransport }) => {
        if (!active) return;
        const bridge = new AppBridge(
          null,
          { name: "Runoza", version: "1" },
          {
            message: { text: {} },
            updateModelContext: { text: {} },
            serverTools: {},
            sandbox: {},
          },
          {
            hostContext: {
              displayMode: "inline",
              ...context.current,
              availableDisplayModes: ["inline", "fullscreen"],
            },
          },
        );
        const syncContext = () =>
          bridge.setHostContext({
            ...context.current,
            displayMode: node.current?.closest(".widget-expanded")
              ? "fullscreen"
              : "inline",
            availableDisplayModes: ["inline", "fullscreen"],
          });
        updateContext.current = syncContext;
        const observer = new MutationObserver(syncContext);
        const block = node.current?.closest(".inline-widget");
        if (block)
          observer.observe(block, {
            attributes: true,
            attributeFilter: ["class"],
          });
        close = () => {
          observer.disconnect();
          void bridge.close();
        };
        bridge.oninitialized = () => {
          void (async () => {
            await bridge.sendToolInput({ arguments: app.input });
            await bridge.sendToolResult(
              app.result as Parameters<typeof bridge.sendToolResult>[0],
            );
          })().catch(() => latest.current.failure("MCP"));
        };
        bridge.onsizechange = ({ height }) => {
          if (height) size(height);
        };
        bridge.onmessage = async ({ content }) => {
          suggest(
            content
              .flatMap((c) => (c.type === "text" ? [c.text] : []))
              .join(" ")
              .slice(0, 2000),
          );
          return {};
        };
        bridge.onupdatemodelcontext = async ({
          content,
          structuredContent,
        }) => {
          suggest(
            JSON.stringify({ content, structuredContent }).slice(0, 2000),
          );
          return {};
        };
        bridge.oncalltool = async ({ name, arguments: args }) => {
          if (name === app.tool)
            suggest(JSON.stringify({ name, arguments: args }).slice(0, 2000));
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "Not executed. Requires an explicit user request in the conversation.",
              },
            ],
          };
        };
        bridge.onrequestdisplaymode = async ({ mode }) => {
          if (mode === "fullscreen" && navigator.userActivation.isActive) {
            latest.current.expand();
            return { mode };
          }
          return { mode: "inline" };
        };
        await bridge.connect(new PostMessageTransport(win, win));
        start();
      })
      .catch(() => latest.current.failure("MCP"));
  }
  return (
    <>
      {!paused && (
        <div
          ref={surface}
          className="widget-canvas"
          style={asleep ? { height } : undefined}
        >
          {!asleep && (
            <iframe
              ref={node}
              className="widget-frame"
              title={w.title}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              src={api.url("/widget-frame")}
              style={{ height }}
              onLoad={mount}
            />
          )}
          {picking && (
            <div
              ref={overlay}
              className="widget-pick"
              role="application"
              aria-label={t("Select area")}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  pick(null);
                  return;
                }
                const width = e.currentTarget.clientWidth,
                  h = e.currentTarget.clientHeight;
                const area = picking === "area";
                const [x, y, right, bottom] = drag ?? [
                  width * 0.4,
                  h * 0.4,
                  width * 0.6,
                  h * 0.6,
                ];
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (area)
                    props.select({
                      key: w.key,
                      region: [
                        x / width,
                        y / h,
                        (right - x) / width,
                        (bottom - y) / h,
                      ],
                    });
                  else port.current?.postMessage({ type: "pick", x, y });
                  pick(null);
                  return;
                }
                if (!e.key.startsWith("Arrow")) return;
                e.preventDefault();
                const dx =
                  e.key === "ArrowLeft" ? -8 : e.key === "ArrowRight" ? 8 : 0;
                const dy =
                  e.key === "ArrowUp" ? -8 : e.key === "ArrowDown" ? 8 : 0;
                if (area && e.shiftKey)
                  setDrag([
                    x,
                    y,
                    Math.max(x + 1, Math.min(width, right + dx)),
                    Math.max(y + 1, Math.min(h, bottom + dy)),
                  ]);
                else {
                  const left = Math.max(
                    0,
                    Math.min(width - (area ? right - x : 1), x + dx),
                  );
                  const top = Math.max(
                    0,
                    Math.min(h - (area ? bottom - y : 1), y + dy),
                  );
                  setDrag([left, top, left + right - x, top + bottom - y]);
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const [x, y] = pointer(e);
                setDrag([x, y, x, y]);
              }}
              onPointerMove={(e) => {
                if (drag) setDrag([drag[0], drag[1], ...pointer(e)]);
              }}
              onPointerCancel={() => setDrag(undefined)}
              onPointerUp={(e) => {
                if (!drag) return;
                const [x, y] = pointer(e);
                const { width, height: h } =
                  e.currentTarget.getBoundingClientRect();
                const clamp = (n: number) => Math.max(0, Math.min(n, 1));
                if (picking === "element")
                  port.current?.postMessage({ type: "pick", x, y });
                else
                  props.select({
                    key: w.key,
                    region: [
                      clamp(Math.min(drag[0], x) / width),
                      clamp(Math.min(drag[1], y) / h),
                      clamp(Math.abs(drag[0] - x) / width),
                      clamp(Math.abs(drag[1] - y) / h),
                    ],
                  });
                pick(null);
                setDrag(undefined);
              }}
            >
              {!drag && (
                <span
                  style={{
                    left: "40%",
                    top: "40%",
                    width: picking === "area" ? "20%" : 6,
                    height: picking === "area" ? "20%" : 6,
                  }}
                />
              )}
              {drag && picking === "element" && (
                <span
                  style={{ left: drag[0], top: drag[1], width: 6, height: 6 }}
                />
              )}
              {drag && picking === "area" && (
                <span
                  style={{
                    left: Math.min(drag[0], drag[2]),
                    top: Math.min(drag[1], drag[3]),
                    width: Math.abs(drag[2] - drag[0]),
                    height: Math.abs(drag[3] - drag[1]),
                  }}
                />
              )}
            </div>
          )}
        </div>
      )}
      <Flex gap="spacing-2" wrap>
        <Button
          size="s"
          view={picking === "element" ? "action" : "flat"}
          disabled={!ready || paused}
          onClick={() => pick(picking === "element" ? null : "element")}
        >
          {t(picking === "element" ? "Pick an element" : "Select element")}
        </Button>
        <Button
          size="s"
          view={picking === "area" ? "action" : "flat"}
          disabled={!ready || paused}
          onClick={() => pick(picking === "area" ? null : "area")}
        >
          {t("Select area")}
        </Button>
        <Button
          size="s"
          view="flat-secondary"
          onClick={() => {
            cleanup.current();
            sleep(false);
            pause(!paused);
            pick(null);
            setReady(false);
          }}
        >
          {t(paused ? "Resume" : "Stop")}
        </Button>
        {w.external && (
          <Text color="secondary">
            {t("External app · summary export only")}
          </Text>
        )}
      </Flex>
      {suggestion && (
        <Flex gap="spacing-2" wrap alignItems="center">
          <Text>{suggestion}</Text>
          <Button
            size="s"
            onClick={() => {
              props.select({ key: w.key, note: suggestion });
              suggest("");
            }}
          >
            {t("Select")}
          </Button>
          <Button size="s" onClick={() => suggest("")}>
            {t("Cancel")}
          </Button>
        </Flex>
      )}
    </>
  );
}
