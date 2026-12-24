"use client";

import { useEffect, useRef, ViewTransition } from "react";
import { usePathname } from "next/navigation";

/** Fire before a programmatic router.push so the bar shows (links are automatic). */
export const startNavProgress = () => window.dispatchEvent(new Event("nav-progress:start"));

/**
 * Thin accent-coloured bar at the top while a page is loading: starts when an
 * internal link to another page is clicked, finishes when the URL changes.
 * Styles in globals.css (.nav-progress).
 */
export function NavProgress() {
  const bar = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const timers = useRef<number[]>([]);

  const set = (state: "idle" | "loading" | "done") => {
    if (bar.current) bar.current.dataset.state = state;
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const start = () => {
      clearTimers();
      set("idle");
      // Next frame, so the bar animates from 0 again.
      requestAnimationFrame(() => set("loading"));
      // Never leave it hanging (e.g. a navigation that went nowhere).
      timers.current.push(window.setTimeout(() => set("done"), 10_000));
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || !a.href) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return; // same page / #anchor
      start();
    };
    // Capture phase: <Link> calls preventDefault() in its own handler.
    document.addEventListener("click", onClick, true);
    window.addEventListener("nav-progress:start", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("nav-progress:start", start);
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (bar.current?.dataset.state !== "loading") return;
    clearTimers();
    set("done");
    timers.current.push(window.setTimeout(() => set("idle"), 500));
  }, [pathname]);

  return (
    <ViewTransition name="nav-progress">
      <div ref={bar} className="nav-progress" data-state="idle" aria-hidden />
    </ViewTransition>
  );
}
