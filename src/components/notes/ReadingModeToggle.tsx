"use client";

import { useEffect, useState } from "react";

// 閱讀模式: switch the note from the pixel font to a plain one (Noto Sans TC,
// loaded on demand — see shell.ts).
// Stored in localStorage and applied before first paint by the theme script
// (the `reading` class on <html>); styles are in globals.css (.note-reading).
export function ReadingModeToggle({ label, className = "" }: { label: string; className?: string }) {
  const [on, setOn] = useState(false);

  useEffect(() => {
    // Sync with the class the theme script already set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(document.documentElement.classList.contains("reading"));
  }, []);

  const toggle = () => {
    const next = !document.documentElement.classList.contains("reading");
    if (next) (window as Window & { __loadReadingFont?: () => void }).__loadReadingFont?.();
    document.documentElement.classList.toggle("reading", next);
    // Quick fade so the font swap doesn't jump.
    for (const el of document.querySelectorAll<HTMLElement>(".note-reading")) {
      el.classList.remove("font-swap");
      void el.offsetWidth; // restart the animation
      el.classList.add("font-swap");
    }
    try {
      localStorage.setItem("reading", next ? "1" : "0");
    } catch {}
    setOn(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      className={`inline-flex items-center gap-2 transition-colors ${className} ${
        on ? "!border-accent !text-accent" : ""
      }`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 3.5h4a2 2 0 0 1 2 2v7a1.5 1.5 0 0 0-1.5-1.5H2zM14 3.5h-4a2 2 0 0 0-2 2v7a1.5 1.5 0 0 1 1.5-1.5H14z" />
      </svg>
      <span>{label}</span>
      <span
        aria-hidden
        className={`ml-1 inline-block h-3 w-6 rounded-full border border-current p-px transition-colors`}
      >
        <span
          className={`block h-full w-2.5 rounded-full bg-current transition-transform ${
            on ? "translate-x-2.5" : ""
          }`}
        />
      </span>
    </button>
  );
}
