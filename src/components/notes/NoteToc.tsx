"use client";

import { useEffect, useState } from "react";

interface TocItem {
  id: string;
  text: string;
  level: number;
}

/**
 * "On this page": built from the headings MarkdownBody rendered inside
 * #`containerId` (so ids always match), with the section being read highlighted.
 */
export function NoteToc({ containerId, title }: { containerId: string; title: string }) {
  const [items, setItems] = useState<TocItem[]>([]);
  const [active, setActive] = useState<string | null>(null);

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

  if (items.length < 2) return null;

  return (
    <nav aria-label={title} className="text-sm">
      <p className="mb-3 font-semibold">{title}</p>
      <ul className="border-l border-border">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth" });
                history.replaceState(null, "", `#${item.id}`);
                setActive(item.id);
              }}
              className={`-ml-px block border-l py-1 transition-colors ${
                item.level === 3 ? "pl-7" : "pl-4"
              } ${
                active === item.id
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted hover:text-foreground"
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
