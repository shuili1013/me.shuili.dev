"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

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

  if (notes.length === 0) return <p className="text-muted">{labels.empty}</p>;

  const tagButton = (tag: string | null, text: string) => (
    <button
      key={tag ?? "__all"}
      type="button"
      onClick={() => setActive(tag)}
      className={`underline-offset-4 transition-colors hover:text-foreground ${
        active === tag ? "text-foreground underline" : "text-muted"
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
        className="mb-4 w-full border border-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-foreground/50"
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
        <ul className="divide-y divide-border border-y border-border">
          {shown.map((n) => (
            <li key={n.path}>
              <Link
                href={`/${locale}${n.path}/`}
                className="group block py-4 transition-colors"
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-semibold group-hover:underline group-hover:underline-offset-4">
                    {n.isPrivate && (
                      <span className="mr-2 text-xs text-muted" title={labels.private}>
                        🔒
                      </span>
                    )}
                    {n.title}
                  </span>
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
