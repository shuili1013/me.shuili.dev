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
