"use client";

import { useState } from "react";

/** Copies the prepared "cite for AI" prompt (built at build time) to the clipboard. */
export function AiCopyButton({
  prompt,
  labels,
  className = "",
}: {
  prompt: string;
  labels: { copy: string; copied: string; failed: string };
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setState("copied");
    } catch {
      // Fallback for browsers without the async clipboard API.
      try {
        const ta = document.createElement("textarea");
        ta.value = prompt;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        setState(ok ? "copied" : "failed");
      } catch {
        setState("failed");
      }
    }
    setTimeout(() => setState("idle"), 2500);
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={`${Math.round(prompt.length / 1000)}k chars`}
      className={`inline-flex items-center gap-2 transition-colors ${className}`}
    >
      <span aria-hidden className={state === "copied" ? "pop text-accent" : ""}>
        {state === "copied" ? "✓" : "✦"}
      </span>
      {state === "copied" ? labels.copied : state === "failed" ? labels.failed : labels.copy}
    </button>
  );
}
