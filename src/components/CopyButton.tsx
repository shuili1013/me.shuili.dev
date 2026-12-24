"use client";

import { useState, type ReactNode } from "react";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers without the async clipboard API.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export const CopyIcon = () => (
  <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
  </svg>
);

export const CheckIcon = () => (
  <svg aria-hidden viewBox="0 0 16 16" className="pop h-3.5 w-3.5 text-accent" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M3 8.5l3 3 7-7" />
  </svg>
);

/**
 * Shows `labels[index]`, but always takes the width of the widest label, so a
 * button doesn't grow (and push its neighbours to the next line) when its text
 * changes to "已複製" and back.
 */
export function SwapLabel({ labels, index }: { labels: string[]; index: number }) {
  return (
    <span className="grid justify-items-center">
      {labels.map((label, i) => (
        <span
          key={i}
          aria-hidden={i !== index}
          className={`col-start-1 row-start-1 transition-opacity duration-150 ${
            i === index ? "" : "invisible opacity-0"
          }`}
        >
          {label}
        </span>
      ))}
    </span>
  );
}

/**
 * Button that copies `text`. With `label` it shows icon + text (toolbar style);
 * without, an icon-only button (code blocks) with `ariaLabel`.
 */
export function CopyButton({
  text,
  label,
  copiedLabel,
  ariaLabel,
  icon,
  className = "",
}: {
  text: string;
  label?: string;
  copiedLabel: string;
  ariaLabel?: string;
  icon?: ReactNode;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onClick = async () => {
    if (await copyText(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ? undefined : copied ? copiedLabel : ariaLabel}
      title={label ? undefined : copied ? copiedLabel : ariaLabel}
      className={`inline-flex items-center gap-2 transition-colors ${className}`}
    >
      {copied ? <CheckIcon /> : (icon ?? <CopyIcon />)}
      {label && <SwapLabel labels={[label, copiedLabel]} index={copied ? 1 : 0} />}
    </button>
  );
}
