import type { FastifyInstance } from "fastify";

// Serialized into a fixed bootstrap document. No model content is interpolated into the route.
function frameRuntime() {
  window.addEventListener("message", function init(event) {
    if (
      event.source !== parent ||
      event.data !== "runoza:mount" ||
      event.ports.length !== 1
    )
      return;
    window.removeEventListener("message", init);
    const port = event.ports[0];
    port.onmessage = ({ data }) => {
      if (typeof data?.html !== "string") return;
      let lastHeight = 0,
        failed = false;
      const send = (type: string, payload: unknown) =>
        port.postMessage({ type, payload });
      const fail = (reason: string) => {
        if (!failed) send("error", reason.slice(0, 240));
        failed = true;
      };
      document.open();
      window.addEventListener(
        "error",
        (e) => fail(e.message || "Resource unavailable"),
        true,
      );
      window.addEventListener("unhandledrejection", () =>
        fail("Script rejected"),
      );
      document.addEventListener("securitypolicyviolation", (e) =>
        fail(e.effectiveDirective),
      );
      Object.defineProperty(window, "runoza", {
        value: Object.freeze({
          ask: (text: string) => {
            if (navigator.userActivation.isActive && typeof text === "string")
              send("ask", text.slice(0, 2000));
          },
        }),
      });
      const describe = (element: Element) => {
        const target =
          element.closest("[data-key],[aria-label],button,label,svg text") ??
          element;
        const rect = target.getBoundingClientRect();
        const clamp = (n: number) => Math.min(1, Math.max(0, n));
        return {
          note: [
            target.getAttribute("data-key"),
            target.getAttribute("aria-label") ||
              target.textContent?.trim().slice(0, 280),
          ]
            .filter(Boolean)
            .join(" · ")
            .slice(0, 500),
          region: [
            clamp(rect.left / innerWidth),
            clamp(rect.top / innerHeight),
            clamp(rect.width / innerWidth),
            clamp(rect.height / innerHeight),
          ],
        };
      };
      window.addEventListener(
        "click",
        (e) => {
          if (!(e.target instanceof Element)) return;
          if (e.target.closest("a,area")) {
            e.preventDefault();
            send("blocked", "navigation");
          }
        },
        true,
      );
      window.addEventListener("submit", (e) => e.preventDefault(), true);
      port.onmessage = (e) => {
        if (e.data?.type === "pick") {
          const element = document.elementFromPoint(e.data.x, e.data.y);
          if (element) send("select", describe(element));
        }
        if (e.data?.type === "snapshot") {
          const root = document.documentElement.cloneNode(true) as HTMLElement;
          const body = root.querySelector("body")!;
          // The SVG host has no document viewport or scrolling body. Preserve the
          // measured body box, including collapsed margins and the scroll offset.
          const box = document.body.getBoundingClientRect();
          const place = (node: HTMLElement, styles: Record<string, string>) => {
            for (const [k, v] of Object.entries(styles))
              node.style.setProperty(k, v, "important");
          };
          place(root, {
            position: "relative",
            width: innerWidth + "px",
            height: innerHeight + "px",
            margin: "0",
            padding: "0",
            border: "0",
            overflow: "hidden",
          });
          place(body, {
            position: "absolute",
            left: box.left + "px",
            top: box.top + "px",
            width: box.width + "px",
            height: box.height + "px",
            "box-sizing": "border-box",
            margin: "0",
          });
          body.querySelectorAll("input,textarea,select").forEach((el) => {
            el.removeAttribute("value");
            if (el.tagName === "TEXTAREA") el.textContent = "";
          });
          root
            .querySelectorAll("script,iframe,object,embed,link,meta,base,title")
            .forEach((el) => el.remove());
          body.querySelectorAll("canvas").forEach((el, i) => {
            const img = new Image();
            try {
              img.src = document.querySelectorAll("canvas")[i].toDataURL();
            } catch {
              return;
            }
            el.replaceWith(img);
          });
          const markup = new XMLSerializer().serializeToString(root);
          send("snapshot", markup.length < 3000000 ? markup : "");
        }
      };
      // In quirks mode the body can grow with the iframe viewport on every resize.
      document.write(
        /^\s*<!doctype\b/i.test(data.html)
          ? data.html
          : "<!doctype html>" + data.html,
      );
      document.close();
      const saved = data.controls ?? {};
      const controls = () =>
        Array.from(
          document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
            "input[type=range], input[type=checkbox],select",
          ),
        );
      for (const [i, el] of controls().entries())
        if (saved[i] !== undefined) {
          if (el instanceof HTMLInputElement && el.type === "checkbox")
            el.checked = !!saved[i];
          else el.value = String(saved[i]);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
        }
      // Only a real interaction can stage a preview. Restoring controls, scripts
      // and free-text input must never add anything to the user's next message.
      const preview = (changed: boolean) => {
        const labels = controls()
          .slice(0, 40)
          .filter((el) => el.getClientRects().length)
          .map((el) => {
            const label =
              el.getAttribute("aria-label") ||
              el.labels?.[0]?.innerText ||
              el.name;
            const value =
              el instanceof HTMLSelectElement
                ? el.selectedOptions[0]?.text
                : el.type === "checkbox"
                  ? String(el.checked)
                  : el.value;
            return [label?.trim().slice(0, 60), value?.slice(0, 80)]
              .filter(Boolean)
              .join(" = ");
          });
        const lines = document.body.innerText
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const numeric = (line: string) => /\p{N}/u.test(line);
        const visible = lines
          .filter(
            (s, i) =>
              numeric(s) || (s.length <= 60 && numeric(lines[i + 1] ?? "")),
          )
          .slice(0, 24)
          .join(" · ");
        send("preview", {
          changed,
          note: [...labels, visible].filter(Boolean).join(" · ").slice(0, 720),
        });
      };
      if (controls().length) preview(false);
      document.addEventListener(
        "change",
        (event) => {
          if (!event.isTrusted || !controls().some((el) => el === event.target))
            return;
          requestAnimationFrame(() => {
            send(
              "controls",
              controls()
                .slice(0, 40)
                .map((el) =>
                  el instanceof HTMLInputElement && el.type === "checkbox"
                    ? el.checked
                    : el.value.slice(0, 128),
                ),
            );
            preview(true);
          });
        },
        true,
      );
      const resize = () => {
        const body = document.body;
        if (!body) return;
        const bounds = body.getBoundingClientRect();
        const margin =
          Number.parseFloat(getComputedStyle(body).marginBottom) || 0;
        // A 100vh body must not add its own margins to the next viewport indefinitely.
        const fullHeight = Math.abs(bounds.height - innerHeight) < 1;
        const content = fullHeight
          ? innerHeight
          : bounds.top + Math.max(bounds.height, body.scrollHeight) + margin;
        const h = Math.min(1000, Math.max(80, Math.ceil(content)));
        if (lastHeight !== h) {
          lastHeight = h;
          send("height", h);
        }
      };
      new ResizeObserver(resize).observe(document.body);
      resize();
      setTimeout(() => {
        if (
          !document.body?.innerText.trim() &&
          !document.querySelector("canvas,svg,img,video,input")
        )
          fail("Empty view");
      }, 3500);
      send("ready", true);
    };
  });
}
export function registerWidgetFrame(app: FastifyInstance) {
  app.get("/api/v1/widget-frame", async (_, res) =>
    res
      .header(
        "Content-Security-Policy",
        "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; connect-src 'none'; object-src 'none'; worker-src 'none'; frame-src 'none'",
      )
      .header(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=(), display-capture=(), clipboard-read=(), clipboard-write=(), payment=(), usb=()",
      )
      .header("Referrer-Policy", "no-referrer")
      .type("text/html")
      .send(
        // tsx wraps local functions in __name during development. Keep that helper local to the bootstrap.
        "<!doctype html><meta charset=utf-8><script>((__name)=>(" +
          frameRuntime.toString() +
          ")())(fn=>fn)<\/script>",
      ),
  );
}
