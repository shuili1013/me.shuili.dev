"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface TocItem {
  id: string;
  text: string;
  level: number;
}

/**
 * 目錄: built from the headings MarkdownBody rendered inside #`containerId`
 * (so ids always match). The accent bar slides to the section being read.
 */
export function NoteToc({ containerId, title }: { containerId: string; title: string }) {
  const [items, setItems] = useState<TocItem[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const [bar, setBar] = useState<{ top: number; height: number } | null>(null);

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return;
    const headings = [...root.querySelectorAll<HTMLElement>("h2[id], h3[id]")];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItems(
      headings.map((h) => ({
        id: h.id,
        text: h.textContent?.trim() ?? "",
        level: h.tagName === "H3" ? 3 : 2,
      })),
    );
    if (headings.length === 0) return;

    // Active = the last heading scrolled past the top ~30% of the viewport.
    const update = () => {
      const line = window.innerHeight * 0.3;
      let current = headings[0].id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= line) current = h.id;
        else break;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [containerId]);

  // Move the indicator to the active entry.
  useLayoutEffect(() => {
    const el = active
      ? list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(active)}"]`)
      : null;
    setBar(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
    // Keep it visible when the TOC itself scrolls.
    el?.scrollIntoView({ block: "nearest" });
  }, [active, items]);

  if (items.length < 2) return null;

  return (
    <nav aria-label={title} className="text-sm">
      <p className="mb-3 font-semibold">{title}</p>
      <ul ref={list} className="relative border-l border-border">
        {bar && (
          <span
            aria-hidden
            className="absolute -left-px w-px bg-accent transition-[top,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ top: bar.top, height: bar.height }}
          />
        )}
        {items.map((item) => (
          <li key={item.id} data-id={item.id}>
            <a
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth" });
                history.replaceState(null, "", `#${item.id}`);
                setActive(item.id);
              }}
              className={`block py-1 transition-colors ${item.level === 3 ? "pl-7" : "pl-4"} ${
                active === item.id ? "text-accent" : "text-muted hover:text-foreground"
              }`}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
