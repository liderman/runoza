import type { Language } from "@runoza/ui/language";
import { translate } from "@runoza/ui/language";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Button, Icon } from "@gravity-ui/uikit";
import { ArrowDown } from "@gravity-ui/icons";
/** Own the scroll viewport, not AIKit's internal DOM. Reading above never follows tokens. */
export function ConversationHistory({
  children,
  conversationId,
  locale,
}: {
  children: ReactNode;
  conversationId: string | null;
  locale: Language;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    content = useRef<HTMLDivElement>(null),
    pinned = useRef(true),
    lastTop = useRef(0);
  const [away, setAway] = useState(false);
  useLayoutEffect(() => {
    pinned.current = true;
    setAway(false);
    const element = viewport.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
      lastTop.current = element.scrollTop;
    }
  }, [conversationId]);
  useLayoutEffect(() => {
    const element = viewport.current,
      inner = content.current;
    if (!element || !inner) return;
    const observer = new ResizeObserver(() => {
      if (pinned.current) {
        element.scrollTop = element.scrollHeight;
        lastTop.current = element.scrollTop;
      } else if (
        element.scrollHeight - element.clientHeight - element.scrollTop <
        2
      ) {
        pinned.current = true;
        setAway(false);
      }
    });
    observer.observe(inner);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="conversation-scroll-frame">
      <div
        ref={viewport}
        className="conversation-scroll"
        onScroll={(event) => {
          const element = event.currentTarget;
          const near =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            64;
          // A delayed scroll event from our last write can see a taller answer,
          // or a smaller viewport after the plan appeared. Only moving up
          // breaks follow mode. Browser clamping always lands at the bottom.
          if (near) pinned.current = true;
          else if (
            element.scrollTop < lastTop.current ||
            (lastTop.current === 0 && element.scrollTop > 0)
          )
            pinned.current = false;
          lastTop.current = element.scrollTop;
          setAway(!pinned.current);
        }}
      >
        <div ref={content}>{children}</div>
      </div>
      {away && (
        <Button
          className="conversation-jump"
          view="raised"
          onClick={() => {
            pinned.current = true;
            setAway(false);
            const element = viewport.current!;
            element.scrollTo({
              top: element.scrollHeight,
              behavior: "instant",
            });
            lastTop.current = element.scrollTop;
          }}
        >
          <Icon data={ArrowDown} />
          {locale === "ru"
            ? "К последним сообщениям"
            : translate(locale, "Latest messages")}
        </Button>
      )}
    </div>
  );
}
