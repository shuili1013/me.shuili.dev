"use client";

import { useState } from "react";
import { CheckIcon, copyText, SwapLabel } from "@/components/CopyButton";

/** Copies the note's link. */
export function ShareButton({
  labels,
  className = "",
}: {
  labels: { share: string; copied: string };
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onClick = async () => {
    if (await copyText(location.href.split("#")[0])) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button type="button" onClick={onClick} className={`inline-flex items-center gap-2 transition-colors ${className}`}>
      {copied ? (
        <CheckIcon />
      ) : (
        <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M8 10V2.5M5 5.5l3-3 3 3M3.5 8.5v4a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4" />
        </svg>
      )}
      <SwapLabel labels={[labels.share, labels.copied]} index={copied ? 1 : 0} />
    </button>
  );
}
