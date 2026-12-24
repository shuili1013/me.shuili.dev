// Helpers for React <ViewTransition> names (must be valid CSS identifiers and
// unique on a page). Same kind + key on two pages → that element morphs.
export function vtName(kind: string, key: string): string {
  return `${kind}-${key.replace(/[^a-zA-Z0-9_-]/g, (c) => `_${c.codePointAt(0)!.toString(16)}`)}`;
}

export const FORWARD = ["nav-forward"];
export const BACK = ["nav-back"];
