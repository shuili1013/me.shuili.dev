import { cache } from "react";
import { createClient } from "@sanity/client";
import type { Locale } from "@/i18n/config";
import { client } from "./client";
import { apiVersion, dataset, hasSanity, projectId } from "./env";
import { headingId, isPdfUrl, MISSING_NOTE_HREF } from "./markdown";

// Notes (an Obsidian-style knowledge base). Everything here runs at build time:
// [[wikilinks]], backlinks, graph data, PDF text and the "cite for AI" prompt
// are all computed once and baked into the static pages.
//
// Visibility: private notes have `private.` ids, which Sanity never returns to
// unauthenticated reads. They're only fetched when NOTES_PRIVATE=1 and a read
// token is set, and are only rendered under /notes/private/ (which must be put
// behind Cloudflare Access). Public pages never see private notes at all.

export const SITE_URL = "https://me.shuili.dev";

const hasReadToken = Boolean(process.env.SANITY_READ_TOKEN);

/** /notes/private/ (everything, behind Cloudflare Access) is opt-in. */
export const privateNotesEnabled = process.env.NOTES_PRIVATE === "1" && hasReadToken;

export type NoteScope = "public" | "all";

export interface Note {
  id: string;
  title: string;
  slug: string;
  aliases: string[];
  tags: string[];
  summary: string;
  /** Raw Markdown as written in the Studio. */
  content: string;
  /** ISO date-time of the last edit. */
  updatedAt: string;
  isPrivate: boolean;
  /**
   * Private notes shared by link + PIN: the random key of /<locale>/s/<key>/.
   * The PIN itself never reaches the pages (see scripts/share-manifest.mjs).
   */
  shareKey: string | null;
  /** Path without the locale prefix, e.g. `/notes/fdm` or `/notes/private/x`. */
  path: string;
}

export interface GraphNode {
  id: string;
  title: string;
  path: string;
  tags: string[];
  /** Number of links in + out. */
  degree: number;
}

export interface GraphLink {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

interface RawNote {
  _id: string;
  title?: string | null;
  slug?: string | null;
  aliases?: string[] | null;
  tags?: string[] | null;
  summary?: string | null;
  content?: string | null;
  _updatedAt: string;
  shareKey?: string | null;
}

const NOTE_QUERY = `*[_type == "note" && defined(slug.current)]{
  _id, title, "slug": slug.current, aliases, tags, summary, content, _updatedAt
} | order(_updatedAt desc)`;

// Only private notes can be shared, and only with a 4-character PIN set
// (the schema enforces 4 digits).
const SHARE_KEY = `"shareKey": select(_id in path("private.**") && shareEnabled == true && length(sharePin) == 4 => shareKey)`;

function toNote(raw: RawNote): Note {
  const isPrivate = raw._id.startsWith("private.");
  const slug = raw.slug ?? raw._id;
  return {
    id: raw._id,
    title: raw.title?.trim() || slug,
    slug,
    aliases: (raw.aliases ?? []).map((a) => a.trim()).filter(Boolean),
    tags: (raw.tags ?? []).map((t) => t.trim()).filter(Boolean),
    summary: raw.summary?.trim() ?? "",
    content: raw.content ?? "",
    updatedAt: raw._updatedAt,
    isPrivate,
    shareKey: isPrivate && raw.shareKey ? raw.shareKey : null,
    path: isPrivate ? `/notes/private/${slug}` : `/notes/${slug}`,
  };
}

const fetchAllNotes = cache(async (): Promise<Note[]> => {
  if (!hasSanity) return [];
  const publicNotes = await client.fetch<RawNote[]>(NOTE_QUERY);
  let privateNotes: RawNote[] = [];
  // Private notes are needed for /notes/private and for shared links.
  if (hasReadToken) {
    try {
      const tokenClient = createClient({
        projectId,
        dataset,
        apiVersion,
        useCdn: false,
        token: process.env.SANITY_READ_TOKEN,
        // A token can read drafts too; only published content goes on the site.
        perspective: "published",
      });
      privateNotes = await tokenClient.fetch<RawNote[]>(
        `*[_type == "note" && _id in path("private.**") && defined(slug.current)]{
          _id, title, "slug": slug.current, aliases, tags, summary, content, _updatedAt, ${SHARE_KEY}
        } | order(_updatedAt desc)`,
      );
    } catch (e) {
      // A bad/expired token shouldn't take the public site down with it.
      console.warn(`[notes] could not read private notes: ${(e as Error).message}`);
    }
  }
  return [...publicNotes, ...privateNotes]
    .filter((n) => !n._id.startsWith("drafts."))
    .map(toNote);
});

export async function getNotes(scope: NoteScope): Promise<Note[]> {
  const all = await fetchAllNotes();
  return scope === "all" ? all : all.filter((n) => !n.isPrivate);
}

// --- Markdown helpers ---------------------------------------------------------

/**
 * Apply `fn` to the parts of `md` outside fenced code blocks and inline code,
 * so `[[x]]` inside code is left alone.
 */
export function mapOutsideCode(md: string, fn: (text: string) => string): string {
  const CODE = /(^(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\2[^\n]*$|(?![\s\S]))|`[^`\n]+`)/gm;
  let out = "";
  let last = 0;
  for (const m of md.matchAll(CODE)) {
    out += fn(md.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  return out + fn(md.slice(last));
}

const WIKILINK = /!?\[\[([^[\]\n]+?)\]\]/g;

export interface WikiTarget {
  /** Note name as written (before `#` / `|`). */
  target: string;
  /** Heading after `#`, if any. */
  heading: string;
  /** Text to show. */
  label: string;
}

function parseWikilink(inner: string): WikiTarget {
  const [ref, alias] = inner.split("|", 2);
  const [target, heading = ""] = ref.split("#", 2);
  const t = target.trim();
  return {
    target: t,
    heading: heading.trim(),
    label: (alias ?? "").trim() || (t ? t : heading.trim()),
  };
}

/** All `[[targets]]` in a note (outside code), in order, duplicates kept. */
export function extractWikilinks(md: string): WikiTarget[] {
  const found: WikiTarget[] = [];
  mapOutsideCode(md, (text) => {
    for (const m of text.matchAll(WIKILINK)) found.push(parseWikilink(m[1]));
    return text;
  });
  return found;
}

const keyOf = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Lookup by title, alias or slug (case-insensitive). */
function buildResolver(notes: Note[]) {
  const map = new Map<string, Note>();
  // Titles win over aliases, aliases over slugs.
  for (const n of notes) if (!map.has(keyOf(n.slug))) map.set(keyOf(n.slug), n);
  for (const n of notes) for (const a of n.aliases) map.set(keyOf(a), n);
  for (const n of notes) map.set(keyOf(n.title), n);
  return (target: string) => map.get(keyOf(target)) ?? null;
}

const escapeLabel = (s: string) => s.replace(/([[\]\\])/g, "\\$1");

/**
 * Turn `[[wikilinks]]` into ordinary Markdown links: to the note's page when it
 * resolves within `notes`, otherwise to MISSING_NOTE_HREF (rendered greyed out).
 */
export function resolveWikilinks(
  md: string,
  notes: Note[],
  hrefFor: (note: Note, heading: string) => string,
): string {
  const resolve = buildResolver(notes);
  return mapOutsideCode(md, (text) =>
    text.replace(WIKILINK, (_, inner: string) => {
      const link = parseWikilink(inner);
      const note = link.target ? resolve(link.target) : null;
      const label = escapeLabel(link.label || note?.title || "");
      return note
        ? `[${label}](${hrefFor(note, link.heading)})`
        : `[${label}](${MISSING_NOTE_HREF})`;
    }),
  );
}

// --- graph ----------------------------------------------------------------------

export interface NoteIndex {
  notes: Note[];
  bySlug: Map<string, Note>;
  /** note id → ids it links to (unique, in order). */
  outgoing: Map<string, string[]>;
  /** note id → ids that link to it. */
  incoming: Map<string, string[]>;
  graph: GraphData;
}

export const getNoteIndex = cache(async (scope: NoteScope): Promise<NoteIndex> =>
  buildIndex(await getNotes(scope)),
);

/** Private notes shared by link. */
export async function getSharedNotes(): Promise<Note[]> {
  return (await getNotes("all")).filter((n) => n.shareKey);
}

/**
 * Index for a shared note's page: the public notes plus this one (at its
 * /s/<key> path). Links to other private notes show as missing, and nothing
 * else private appears.
 */
export const getSharedIndex = cache(async (shareKey: string) => {
  const shared = (await getSharedNotes()).find((n) => n.shareKey === shareKey);
  if (!shared) return null;
  const note: Note = { ...shared, path: `/s/${shareKey}` };
  return { note, index: buildIndex([...(await getNotes("public")), note]) };
});

function buildIndex(notes: Note[]): NoteIndex {
  const resolve = buildResolver(notes);
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>(notes.map((n) => [n.id, []]));

  for (const n of notes) {
    const targets = [
      ...new Set(
        extractWikilinks(n.content)
          .map((l) => resolve(l.target)?.id)
          .filter((id): id is string => Boolean(id) && id !== n.id),
      ),
    ];
    outgoing.set(n.id, targets);
    for (const t of targets) incoming.get(t)!.push(n.id);
  }

  const links: GraphLink[] = [];
  const seen = new Set<string>();
  for (const [source, targets] of outgoing) {
    for (const target of targets) {
      const key = [source, target].sort().join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      links.push({ source, target });
    }
  }
  const degree = new Map<string, number>();
  for (const l of links) {
    degree.set(l.source, (degree.get(l.source) ?? 0) + 1);
    degree.set(l.target, (degree.get(l.target) ?? 0) + 1);
  }

  return {
    notes,
    bySlug: new Map(notes.map((n) => [n.slug, n])),
    outgoing,
    incoming,
    graph: {
      nodes: notes.map((n) => ({
        id: n.id,
        title: n.title,
        path: n.path,
        tags: n.tags,
        degree: degree.get(n.id) ?? 0,
      })),
      links,
    },
  };
}

/** The note plus its direct neighbours, for the small graph beside a note. */
export function localGraph(index: NoteIndex, id: string): GraphData {
  const ids = new Set([
    id,
    ...(index.outgoing.get(id) ?? []),
    ...(index.incoming.get(id) ?? []),
  ]);
  return {
    nodes: index.graph.nodes.filter((n) => ids.has(n.id)),
    links: index.graph.links.filter((l) => ids.has(l.source) && ids.has(l.target)),
  };
}

// --- PDF text -------------------------------------------------------------------

const PDF_TEXT_LIMIT = 30_000;

export interface Attachment {
  name: string;
  url: string;
  /** Extracted text, or "" if it couldn't be read. */
  text: string;
  truncated: boolean;
}

/** Links to PDFs in a note: `[name](….pdf)` (outside code). */
export function extractPdfLinks(md: string): { name: string; url: string }[] {
  const found = new Map<string, string>();
  mapOutsideCode(md, (text) => {
    for (const m of text.matchAll(/!?\[([^\]]*)\]\((\S+?)(?:\s+"[^"]*")?\)/g)) {
      const url = m[2].split("#")[0]; // drop #card etc.
      if (isPdfUrl(url) && !found.has(url)) {
        found.set(url, m[1].trim() || decodeURIComponent(url.split("/").pop() ?? ""));
      }
    }
    return text;
  });
  return [...found].map(([url, name]) => ({ url, name }));
}

const pdfTextCache = new Map<string, Promise<string>>();

/** Text of a PDF, fetched once per build. "" on failure (the build goes on). */
function pdfText(url: string): Promise<string> {
  let p = pdfTextCache.get(url);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { extractText, getDocumentProxy } = await import("unpdf");
        const pdf = await getDocumentProxy(new Uint8Array(await res.arrayBuffer()));
        const { text } = await extractText(pdf, { mergePages: false });
        return (text as string[])
          .map((page, i) => `[page ${i + 1}]\n${page.replace(/[ \t]+\n/g, "\n").trim()}`)
          .join("\n\n")
          .trim();
      } catch (e) {
        console.warn(`[notes] could not read PDF ${url}: ${(e as Error).message}`);
        return "";
      }
    })();
    pdfTextCache.set(url, p);
  }
  return p;
}

export async function getAttachments(note: Note): Promise<Attachment[]> {
  return Promise.all(
    extractPdfLinks(note.content).map(async ({ name, url }) => {
      const full = await pdfText(url);
      return {
        name,
        url,
        text: full.slice(0, PDF_TEXT_LIMIT),
        truncated: full.length > PDF_TEXT_LIMIT,
      };
    }),
  );
}

// --- "Cite for AI" prompt ---------------------------------------------------------

const RELATED_LIMIT = 6_000;

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

function noteBody(note: Note, notes: Note[], locale: Locale): string {
  const linked = resolveWikilinks(note.content, notes, (n, heading) =>
    `${SITE_URL}/${locale}${n.path}/${heading ? `#${headingId(heading)}` : ""}`,
  );
  // Links to notes that don't exist (or aren't visible here) → plain text.
  return linked
    .split(`](${MISSING_NOTE_HREF})`)
    .map((part, i, all) =>
      i < all.length - 1 ? part.replace(/\[((?:\\.|[^\]\\])*)$/, "$1") : part,
    )
    .join("")
    .trim();
}

function noteXml(
  note: Note,
  notes: Note[],
  locale: Locale,
  limit = Infinity,
  extra = "",
): string {
  let body = noteBody(note, notes, locale);
  let cut = "";
  if (body.length > limit) {
    body = body.slice(0, limit);
    cut = `\n…[truncated — full text: ${SITE_URL}/${locale}${note.path}/]`;
  }
  const attrs = [
    `title="${attr(note.title)}"`,
    `url="${SITE_URL}/${locale}${note.path}/"`,
    `updated="${note.updatedAt.slice(0, 10)}"`,
    note.tags.length ? `tags="${attr(note.tags.join(", "))}"` : "",
    note.aliases.length ? `aliases="${attr(note.aliases.join(", "))}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const summary = note.summary ? `<summary>${note.summary}</summary>\n` : "";
  return `<note ${attrs}>\n${summary}${body || "[empty]"}${cut}${extra}\n</note>`;
}

/** The note as standalone Markdown (title + body, [[links]] as full URLs). */
export function noteAsMarkdown(index: NoteIndex, note: Note, locale: Locale): string {
  const meta = [
    note.tags.length ? `Tags: ${note.tags.map((t) => `#${t}`).join(" ")}` : "",
    `Source: ${SITE_URL}/${locale}${note.path}/`,
  ].filter(Boolean);
  return `# ${note.title}\n\n${note.summary ? `> ${note.summary}\n\n` : ""}${noteBody(note, index.notes, locale)}\n\n---\n${meta.join("  \n")}\n`;
}

const INTRO: Record<Locale, (title: string) => string> = {
  "zh-TW": (title) =>
    `以下是我個人知識庫裡的筆記〈${title}〉，以及跟它有連結的筆記和附件內容。請以這些內容為主要依據回答我接下來的問題；如果內容沒有提到，請明確說明哪些是你自己的推論。筆記之間的連結已轉成網址。`,
  en: (title) =>
    `Below is the note "${title}" from my personal knowledge base, along with the notes it links to, the notes that link to it, and the text of its attachments. Use them as the main source when answering my next questions, and say clearly when something is your own inference rather than from the notes. Links between notes have been turned into URLs.`,
};

/**
 * Build the text copied by the "cite for AI" button: the note in full, the notes
 * it links to and that link to it, and the text of attached PDFs, wrapped in
 * XML-ish tags so the model can tell the pieces apart.
 */
export async function buildAiPrompt(
  index: NoteIndex,
  note: Note,
  locale: Locale,
): Promise<string> {
  const byId = new Map(index.notes.map((n) => [n.id, n]));
  const linked = (index.outgoing.get(note.id) ?? []).map((id) => byId.get(id)!);
  const backlinks = (index.incoming.get(note.id) ?? [])
    .filter((id) => !(index.outgoing.get(note.id) ?? []).includes(id))
    .map((id) => byId.get(id)!);
  const attachments = await getAttachments(note);

  const parts = [INTRO[locale](note.title), "", noteXml(note, index.notes, locale)];

  if (linked.length) {
    parts.push(
      "",
      `<linked_notes description="notes that this note links to">`,
      ...linked.map((n) => noteXml(n, index.notes, locale, RELATED_LIMIT)),
      `</linked_notes>`,
    );
  }
  if (backlinks.length) {
    parts.push(
      "",
      `<backlinks description="notes that link to this note">`,
      ...backlinks.map((n) => noteXml(n, index.notes, locale, RELATED_LIMIT)),
      `</backlinks>`,
    );
  }
  if (attachments.length) {
    parts.push(
      "",
      `<attachments>`,
      ...attachments.map(
        (a) =>
          `<file name="${attr(a.name)}" url="${a.url}">\n${
            a.text ||
            "[no extractable text — probably a scanned PDF; upload the file itself if needed]"
          }${a.truncated ? "\n…[truncated]" : ""}\n</file>`,
      ),
      `</attachments>`,
    );
  }
  return parts.join("\n");
}
