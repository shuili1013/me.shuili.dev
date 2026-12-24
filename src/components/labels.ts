import type { Dictionary } from "@/i18n/dictionaries";

/** Labels for MarkdownBody's PDF / file / missing-note rendering. */
export function fileLabels(dict: Dictionary) {
  return {
    open: dict.common.fileOpen,
    download: dict.common.fileDownload,
    pdfFallback: dict.common.pdfFallback,
    missingNote: dict.common.missingNote,
    copyCode: dict.common.copyCode,
    copied: dict.common.copied,
  };
}
