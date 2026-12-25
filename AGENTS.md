<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Project conventions

- **No emoji as icons.** Don't use emoji (🔒 📄 ✨ …) or decorative symbols
  (✦ ✓ ★ …) as icons anywhere — site, Studio, or the share-link page. Use the
  pixel icons in `src/components/icons.tsx` (or another SVG drawn in
  `currentColor`); in the Studio, use `@sanity/icons`.
- Colours: the accent is `var(--accent)` (#fbe1a4 dark / #8a6100 light); use
  it for highlights, not for large surfaces.
- Copy is bilingual: add every UI string to both `src/i18n/dictionaries/*.json`
  and the `uiGroups` labels in `src/sanity/schemas/siteSettings.ts`.
