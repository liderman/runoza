import { lazy, Suspense, useContext, useRef, useState, useEffect } from "react";
import type { TMessageContent } from "@gravity-ui/aikit";
import { Button, Flex, Icon, Text, Loader } from "@gravity-ui/uikit";
import { ArrowsExpand, Xmark } from "@gravity-ui/icons";
import type { WidgetMeta } from "@runoza/contracts";
import { translate } from "@runoza/ui/language";
import { WidgetContext } from "./widget-context.tsx";
import "./widgets.css";
const Widget = lazy(() => import("./Widget.tsx"));
export function WidgetPart({ part }: { part: TMessageContent }) {
  const meta = part.data as WidgetMeta;
  const ctx = useContext(WidgetContext);
  const [key, setKey] = useState(meta.key),
    [expanded, setExpanded] = useState(false),
    [visible, show] = useState(false);
  const help = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLElement>(null),
    toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const target = host.current;
    if (!target) return;
    if (!window.IntersectionObserver) {
      show(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          show(true);
          observer.disconnect();
        }
      },
      { rootMargin: "450px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const opener = toggle.current;
    const target = host.current!;
    opener?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") {
        const controls = [
          ...target.querySelectorAll<HTMLElement>(
            "button:not(:disabled),[tabindex='0'],input:not(:disabled),select,textarea,iframe",
          ),
        ].filter((el) => el.offsetWidth > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (
          first &&
          last &&
          ((e.shiftKey && document.activeElement === first) ||
            (!e.shiftKey && document.activeElement === last))
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
      if (e.key === "Escape") {
        setExpanded(false);
        toggle.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded]);
  if (!ctx) return <p>{meta.summary}</p>;
  const siblings = ctx.versions.filter((m) => m.family === meta.family);
  const w = siblings.find((m) => m.key === key) ?? meta;
  const label = translate(ctx.locale, expanded ? "Close" : "Expand");
  return (
    <section
      ref={host}
      aria-label={w.title}
      role={expanded ? "dialog" : undefined}
      aria-modal={expanded || undefined}
      data-widget={w.key}
      className={"inline-widget" + (expanded ? " widget-expanded" : "")}
    >
      <Flex gap="spacing-2" alignItems="center" className="widget-heading">
        <Text variant="subheader-2">
          <bdi>{w.title}</bdi>
        </Text>
        <Flex gap="spacing-1" alignItems="center" className="widget-version">
          {siblings.length < 2 ? (
            <Text color="secondary" variant="caption-2">
              v{w.version}
            </Text>
          ) : (
            siblings.map((s) => (
              <Button
                key={s.key}
                size="xs"
                title={new Date(s.created).toLocaleString(ctx.locale)}
                view={s.key === w.key ? "normal" : "flat-secondary"}
                onClick={() => setKey(s.key)}
              >
                v{s.version}
              </Button>
            ))
          )}
        </Flex>
        <div ref={help} className="widget-help" />
        <Button
          ref={toggle}
          view="flat"
          size="s"
          aria-label={label}
          title={label}
          onClick={() => setExpanded(!expanded)}
        >
          <Icon data={expanded ? Xmark : ArrowsExpand} />
        </Button>
      </Flex>
      <Text color="secondary" className="widget-summary">
        <bdi>{w.summary}</bdi>
      </Text>
      <div className="widget-print">{w.markdown}</div>
      {visible && (
        <Suspense fallback={<Loader size="s" />}>
          <Widget
            key={w.key}
            meta={w}
            help={help.current}
            expand={() => setExpanded(true)}
            collapse={() => setExpanded(false)}
          />
        </Suspense>
      )}
    </section>
  );
}
