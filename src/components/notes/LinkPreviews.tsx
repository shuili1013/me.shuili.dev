"use client";

import { useEffect, useRef, useState } from "react";

export interface NotePreview {
  title: string;
  tags: string[];
  summary: string;
  excerpt: string;
}

interface Shown {
  preview: NotePreview;
  left: number;
  top: number;
  above: boolean;
}

const OPEN_DELAY = 350;
const CLOSE_DELAY = 150;
const WIDTH = 320;

/**
 * Obsidian-style page preview: hovering a link to another note inside
 * #`containerId` shows a small card with its title, tags and the start of its
 * text. `previews` is keyed by link path (e.g. "/zh-TW/notes/fdm/").
 * Mouse only — touch devices just follow the link.
 */
export function LinkPreviews({
  containerId,
  previews,
}: {
  containerId: string;
  previews: Record<string, NotePreview>;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return;

    const linkFor = (target: EventTarget | null) => {
      const a = (target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || !root.contains(a)) return null;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return null;
      const preview = previews[url.pathname];
      return preview ? { a, preview } : null;
    };

    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const hit = linkFor(e.target);
      if (!hit) return;
      clearTimeout(closeTimer.current);
      clearTimeout(openTimer.current);
      openTimer.current = window.setTimeout(() => {
        const r = hit.a.getBoundingClientRect();
        const above = r.bottom + 220 > window.innerHeight && r.top > 240;
        setShown({
          preview: hit.preview,
          left: Math.max(12, Math.min(r.left, window.innerWidth - WIDTH - 12)),
          top: above ? r.top - 8 : r.bottom + 8,
          above,
        });
      }, OPEN_DELAY);
    };
    const onOut = (e: PointerEvent) => {
      if (!linkFor(e.target)) return;
      clearTimeout(openTimer.current);
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY);
    };
    const hide = () => {
      clearTimeout(openTimer.current);
      setShown(null);
    };

    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerout", onOut);
    window.addEventListener("scroll", hide, { passive: true });
    return () => {
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      window.removeEventListener("scroll", hide);
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    };
  }, [containerId, previews]);

  if (!shown) return null;
  const { preview, left, top, above } = shown;

  return (
    <div
      role="tooltip"
      onPointerEnter={() => clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
      className="link-preview fixed z-50 rounded-lg border border-border bg-card p-4 text-sm shadow-xl shadow-black/20"
      style={{
        left,
        top,
        width: WIDTH,
        // `translate`, not `transform`, so the enter animation doesn't fight it.
        translate: above ? "0 -100%" : undefined,
      }}
    >
      <p className="font-semibold text-accent">{preview.title}</p>
      {preview.tags.length > 0 && (
        <p className="mt-1 text-xs text-muted">{preview.tags.map((t) => `#${t}`).join(" ")}</p>
      )}
      {preview.summary && <p className="mt-2 text-foreground/90">{preview.summary}</p>}
      {preview.excerpt && (
        <p className="mt-2 line-clamp-4 text-xs leading-5 text-muted">{preview.excerpt}</p>
      )}
    </div>
  );
}
