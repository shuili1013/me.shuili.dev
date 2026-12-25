"use client";

import { LockIcon } from "@/components/icons";
import { FORWARD, vtName } from "@/components/vt";
import { ViewTransition } from "react";
import Link from "next/link";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

export interface NoteListItem {
  title: string;
  path: string;
  summary: string;
  tags: string[];
  aliases: string[];
  updatedAt: string;
  isPrivate: boolean;
  /** Plain text used for search (title, aliases, summary, body). */
  searchText: string;
}

export function NotesList({
  notes,
  locale,
  labels,
}: {
  notes: NoteListItem[];
  locale: string;
  labels: { search: string; all: string; empty: string; noResults: string; private: string };
}) {
  const tags = useMemo(() => [...new Set(notes.flatMap((n) => n.tags))].sort(), [notes]);
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return notes.filter(
      (n) =>
        (!active || n.tags.includes(active)) &&
        words.every((w) => n.searchText.includes(w)),
    );
  }, [notes, active, query]);

  // FLIP: when the filter changes, slide kept rows to their new place and fade
  // new ones in, instead of the list jumping.
  const listRef = useRef<HTMLUListElement>(null);
  const prevTops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches && prevTops.current.size > 0;
    const next = new Map<string, number>();
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    for (const li of Array.from(ul.children) as HTMLElement[]) {
      const key = li.dataset.key ?? "";
      const top = li.getBoundingClientRect().top;
      next.set(key, top);
      if (!animate) continue;
      const prev = prevTops.current.get(key);
      if (prev === undefined) {
        li.animate(
          [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
          { duration: 220, easing },
        );
      } else if (prev !== top) {
        li.animate([{ transform: `translateY(${prev - top}px)` }, { transform: "none" }], {
          duration: 280,
          easing,
        });
      }
    }
    prevTops.current = next;
  }, [shown]);

  if (notes.length === 0) return <p className="text-muted">{labels.empty}</p>;

  const tagButton = (tag: string | null, text: string) => (
    <button
      key={tag ?? "__all"}
      type="button"
      onClick={() => setActive(tag)}
      className={`underline-offset-4 transition-colors hover:text-foreground ${
        active === tag ? "text-accent underline" : "text-muted"
      }`}
    >
      {text}
    </button>
  );

  return (
    <div>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={labels.search}
        className="mb-4 w-full border border-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-accent"
      />
      {tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {tagButton(null, labels.all)}
          {tags.map((t) => tagButton(t, `#${t}`))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-muted">{labels.noResults}</p>
      ) : (
        <ul
          ref={listRef}
          data-reveal="children"
          className="divide-y divide-border border-y border-border"
        >
          {shown.map((n) => (
            <li key={n.path} data-key={n.path}>
              <Link
                href={`/${locale}${n.path}/`}
                transitionTypes={FORWARD}
                className="group block py-4 transition-[padding] duration-200 hover:pl-2"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <ViewTransition name={vtName("note", n.path)} share="morph">
                  <span className="font-semibold transition-colors group-hover:text-accent">
                    {n.isPrivate && (
                      <span className="mr-2 inline-flex align-[-1px] text-muted" title={labels.private}>
                        <LockIcon className="h-3 w-3" />
                      </span>
                    )}
                    {n.title}
                  </span>
                  </ViewTransition>
                  <time className="shrink-0 text-xs text-muted">{n.updatedAt.slice(0, 10)}</time>
                </div>
                {n.summary && <p className="mt-1 text-sm text-muted">{n.summary}</p>}
                {n.tags.length > 0 && (
                  <p className="mt-1 text-xs text-muted">{n.tags.map((t) => `#${t}`).join(" ")}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
