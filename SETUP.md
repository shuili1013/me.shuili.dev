# Setup — Sanity CMS + Cloudflare Pages

The site is a statically-exported Next.js app. All content lives in **Sanity**
and is edited in the Studio embedded at **`/edit`** (https://me.shuili.dev/edit):

- **網站設定** — site title, title template, description, favicon; navbar
  (logo text, menu items, language/theme toggles); footer copyright and social
  links (preset or uploaded icons); every UI string on the site.
- **個人資料** — home page heading, tags, intro, email, bio, résumé, skills,
  experience.
- **文章** — blog posts (title, summary, tags, and a Markdown body per
  language — drag or paste images and `.glb`/`.gltf` models into the editor).

Every text field has an English and a 中文 version. **Content left blank is not
shown** — there is no placeholder content. Only interface strings (section
headings, "View all", aria labels…) have built-in defaults in
`src/i18n/dictionaries/*.json`, overridable under 網站設定 → 介面文字.

Changes appear on the site only after you **Publish** (drafts are not read) and
the site rebuilds (~1–2 minutes, triggered by the webhook in step 5).

## 1. Create the Sanity project (you)

```bash
npx sanity@latest login          # browser auth
npx sanity@latest init --env     # creates a project, writes projectId/dataset
```

Or create it at https://sanity.io/manage. Note the **projectId** and use dataset
`production`. In the project settings, set the dataset to **public** (read), and
register the Studio: open https://me.shuili.dev/edit and choose **Register this
studio** (use **Add development host** for `http://localhost:3000`).

## 2. Configure env

Copy `.env.example` → `.env.local` and fill in:

```
NEXT_PUBLIC_SANITY_PROJECT_ID=xxxxxxx
NEXT_PUBLIC_SANITY_DATASET=production
NEXT_PUBLIC_SANITY_API_VERSION=2025-01-01
SANITY_STUDIO_PROJECT_ID=xxxxxxx     # same id; read by `npm run studio`
SANITY_STUDIO_DATASET=production
```

## 3. Edit content

Open https://me.shuili.dev/edit (or http://localhost:3000/edit with
`npm run dev`) and log in with your Sanity account. Studio UI language can be
switched between 繁體中文 and English from the user menu.

Social links accept a URL (`https://…`) or a plain email address, which becomes
a `mailto:` link.

Post bodies are **Markdown** (GitHub-flavoured; raw HTML isn't rendered). Drag
or paste an image or a `.glb`/`.gltf` file into the editor and it uploads and
inserts `![](url)` at the cursor. A model URL renders as a 3D viewer, and the
text in the brackets — `![說明](url)` — becomes its caption.

### Posts written before Markdown

The old post fields (cover, rich-text body, 3D models, section order) are no
longer in the Studio. Their data stays in the dataset, and the site still
renders it for a post whose Markdown body is empty, so paste the Markdown in
before removing it ("Unknown fields" → Remove in the Studio).

## 4. Deploy the site to Cloudflare Pages

- Push this repo to GitHub, then in Cloudflare → **Pages → Create → connect repo**.
- Build command: `npm run build` · Output dir: `out`.
- Add env vars (`NEXT_PUBLIC_SANITY_*` as above, plus `NODE_VERSION=22`).
- `public/_redirects` handles `/` → `/en/` and serves the Studio for every
  `/edit/*` URL.

## 5. Auto-rebuild on publish

- Cloudflare Pages → Settings → Build → **Deploy hooks** → create one (branch
  `main`), copy the URL.
- Sanity → **API → Webhooks** → add webhook → paste the URL, dataset
  `production`, trigger on create/update/delete, filter
  `_type in ["siteSettings", "profile", "post", "note"]`, drafts **off**. Now publishing
  in the Studio rebuilds the site automatically.

## Local development

```bash
npm run dev        # site at http://localhost:3000, Studio at /edit
npm run studio     # standalone Studio at http://localhost:3333/edit
npm run typecheck  # tsc --noEmit
```

## Notes (`/notes`)

An Obsidian-style knowledge base. In the Studio: **筆記 → 公開筆記 / 私人筆記**.

- Bodies are Markdown, same editor as posts. Link notes with `[[標題]]`,
  `[[標題|顯示文字]]` or `[[標題#小標題]]`; a note's aliases work too. Links to
  notes that don't exist are shown greyed out.
- Drag any file into the editor: images and `.glb` models embed; other files
  are inserted as `[name](url)`. A PDF alone on its line is embedded as a
  viewer, other files become a download card.
- Pages: `/notes` (search + tags), `/notes/<slug>` (backlinks, local graph,
  "引用給 AI"), `/notes/graph` (whole graph).
- "引用給 AI" copies a prompt with the note, the notes it links to and that
  link to it, and the text of its PDFs (extracted at build time), wrapped in
  `<note>` / `<linked_notes>` / `<backlinks>` / `<attachments>` tags.
- Make sure the Sanity webhook filter includes `"note"` (see above), or
  publishing a note won't rebuild the site.

### Private notes

A private note's document id starts with `private.` — Sanity never returns
those to unauthenticated reads, even in a public dataset. Create one from
**私人筆記 → 新增私人筆記**, or use **改成私人 / 改成公開** in a note's action
menu. Public pages never link to, list or graph private notes.

Private notes are rendered under `/<locale>/notes/private/` only when the build
has `NOTES_PRIVATE=1` and a read token. **Lock the path first**, then turn it on:

1. Cloudflare dashboard → **Zero Trust → Access → Applications → Add an
   application → Self-hosted**. Add these destinations (hostname + path):
   - `me.shuili.dev` / `en/notes/private`
   - `me.shuili.dev` / `zh-TW/notes/private`
   - the same two paths on your `*.pages.dev` hostname
   Policy: **Allow**, include **Emails** = your email. Save, then open
   `https://me.shuili.dev/en/notes/private/` in a private window and check
   that it asks you to log in.
2. Sanity → **API → Tokens** → add a token with **Viewer** rights.
3. Cloudflare Pages → Settings → Environment variables (Production):
   `SANITY_READ_TOKEN` = the token, `NOTES_PRIVATE` = `1`. Redeploy.

Files uploaded to Sanity (PDFs, images) are always public URLs — long and
unguessable, but not protected. Don't upload anything truly sensitive.

### Sharing a private note by link + PIN

Each private note has a **用連結分享** section: turn it on, set a 4-digit PIN,
publish. The share link (`/zh-TW/s/<random>/`) is shown there with a copy
button; regenerate it to kill the old one. Whoever opens the link must enter
the PIN; it's remembered until they close the browser.

How it's protected: the pages are built under `/<locale>/s/<key>/`, but a
Cloudflare Pages Function (`functions/[locale]/s/[[path]].ts`) answers every
request there first and only serves them after the right PIN. PINs are
checked on Cloudflare, never in the page; at build time
`scripts/share-manifest.mjs` stores them only as salted hashes inside the
Function. After 5 wrong tries a visitor is locked out for 15 minutes (30 per
link per hour from everyone).

One-time setup (Cloudflare dashboard):

1. **Sanity read token** — same as for private notes: Pages → Settings →
   Environment variables → `SANITY_READ_TOKEN` (Viewer token). Sharing works
   without `NOTES_PRIVATE` or Cloudflare Access.
2. **KV for the attempt limit** — Workers & Pages → KV → **Create namespace**
   (e.g. `share-limit`). Then your Pages project → Settings → **Bindings** →
   Add → **KV namespace**: variable name `SHARE_LIMIT`, namespace
   `share-limit`. Without it, shared notes refuse to unlock (fail closed).
3. Redeploy.

Attachments (images, PDFs) uploaded to Sanity still have public — if long and
unguessable — URLs; the PIN protects the note page itself.

