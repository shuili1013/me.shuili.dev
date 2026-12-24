// Sanity's default slugify drops non-ASCII, so an all-Chinese title gives an
// empty slug. Keep ASCII words; if none are left, fall back to a short random
// code so the "生成" button always produces something (you can still edit it).
export function slugify(input: string): string {
  const ascii = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  if (ascii.length >= 3) return ascii;
  const code = Math.random().toString(36).slice(2, 8);
  return ascii ? `${ascii}-${code}` : code;
}
