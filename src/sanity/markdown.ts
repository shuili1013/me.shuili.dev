// Shared between the Studio editor and the site.

/** True for .glb / .gltf URLs or file names (query string ignored). */
export function isModelUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return /\.(glb|gltf)$/i.test(url.split(/[?#]/)[0]);
}

/** Add Sanity image-pipeline params to a cdn.sanity.io image URL. */
export function sizedImageUrl(url: string, width = 1200): string {
  if (!url.startsWith("https://cdn.sanity.io/images/") || url.includes("?")) {
    return url;
  }
  return `${url}?w=${width}&fit=max&auto=format`;
}

/** True for .pdf URLs (query string ignored). */
export function isPdfUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return /\.pdf$/i.test(url.split(/[?#]/)[0]);
}

/** True for files uploaded to Sanity (cdn.sanity.io/files/…). */
export function isSanityFileUrl(url: string | undefined | null): boolean {
  return Boolean(url?.startsWith("https://cdn.sanity.io/files/"));
}

/** Anchor id for a heading — used by MarkdownBody and `[[Note#Heading]]`. */
export function headingId(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

/** Marker href for `[[links]]` to notes that don't exist (or aren't visible). */
export const MISSING_NOTE_HREF = "#missing-note";
