/**
 * One-off: convert existing posts from the old fields (cover + Portable Text
 * body + 3D models, ordered by "內容順序") into the Markdown field `content`.
 *
 *   SANITY_WRITE_TOKEN=xxx npx tsx scripts/migrate-to-markdown.ts           # dry run
 *   SANITY_WRITE_TOKEN=xxx npx tsx scripts/migrate-to-markdown.ts --write   # save
 *
 * Needs NEXT_PUBLIC_SANITY_PROJECT_ID (from .env.local or the shell) and a token
 * with Editor rights (sanity.io/manage → API → Tokens). Posts whose Markdown is
 * already filled in are skipped. Old fields are left untouched, so nothing is
 * lost; the site shows Markdown whenever it is present.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@sanity/client";

// Minimal .env.local loader (no extra dependency).
try {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

const projectId =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? process.env.SANITY_STUDIO_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production";
const token = process.env.SANITY_WRITE_TOKEN;
const write = process.argv.includes("--write");

if (!projectId || !token) {
  console.error("需要 NEXT_PUBLIC_SANITY_PROJECT_ID 和 SANITY_WRITE_TOKEN。");
  process.exit(1);
}

const client = createClient({
  projectId,
  dataset,
  token,
  apiVersion: "2025-01-01",
  useCdn: false,
});

// --- Portable Text → Markdown ------------------------------------------------

interface Span {
  _type: "span";
  text: string;
  marks?: string[];
}
interface MarkDef {
  _key: string;
  _type: string;
  href?: string;
}
interface Block {
  _type: string;
  style?: string;
  listItem?: "bullet" | "number";
  level?: number;
  children?: Span[];
  markDefs?: MarkDef[];
  url?: string; // image (projected)
  alt?: string;
  src?: string; // modelBlock (projected)
}

const DECORATORS: Record<string, [string, string]> = {
  strong: ["**", "**"],
  em: ["*", "*"],
  code: ["`", "`"],
  "strike-through": ["~~", "~~"],
  // underline has no Markdown equivalent (and raw HTML is off) — dropped.
};

function spans(block: Block): string {
  const defs = new Map((block.markDefs ?? []).map((d) => [d._key, d]));
  return (block.children ?? [])
    .map((span) => {
      let text = span.text ?? "";
      if (!text) return "";
      for (const mark of span.marks ?? []) {
        const deco = DECORATORS[mark];
        if (deco) {
          // Keep surrounding spaces outside the markers.
          const [, lead, core, trail] = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
          text = core ? `${lead}${deco[0]}${core}${deco[1]}${trail}` : text;
          continue;
        }
        const def = defs.get(mark);
        if (def?._type === "link" && def.href) text = `[${text}](${def.href})`;
      }
      return text;
    })
    .join("");
}

function ptToMarkdown(blocks: Block[] | null | undefined): string {
  const out: string[] = [];
  let prevList = false;
  const counters: number[] = [];

  for (const block of blocks ?? []) {
    if (prevList && !block.listItem) out.push("");
    if (block._type === "image") {
      if (block.url) out.push(`![${block.alt ?? ""}](${block.url})`, "");
      prevList = false;
      continue;
    }
    if (block._type === "modelBlock") {
      if (block.src) out.push(`![](${block.src})`, "");
      prevList = false;
      continue;
    }
    if (block._type !== "block") continue;

    const text = spans(block);
    if (block.listItem) {
      const level = Math.max(1, block.level ?? 1);
      const indent = "   ".repeat(level - 1);
      counters.length = level;
      counters[level - 1] = (counters[level - 1] ?? 0) + 1;
      const bullet = block.listItem === "number" ? `${counters[level - 1]}.` : "-";
      out.push(`${indent}${bullet} ${text}`);
      prevList = true;
      continue;
    }
    prevList = false;
    counters.length = 0;

    const style = block.style ?? "normal";
    const heading = style.match(/^h([1-6])$/);
    if (heading) out.push(`${"#".repeat(Number(heading[1]))} ${text}`, "");
    else if (style === "blockquote")
      out.push(text.split("\n").map((l) => `> ${l}`).join("\n"), "");
    else if (text.trim()) out.push(text.replace(/\n/g, "  \n"), "");
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// --- posts --------------------------------------------------------------------

type Loc<T> = { en?: T | null; zhTW?: T | null } | null;

interface RawPost {
  _id: string;
  slug?: string;
  sections?: (string | null)[] | null;
  cover?: string | null;
  models?: { src?: string | null; caption?: Loc<string> }[] | null;
  model?: string | null;
  body?: Loc<Block[]>;
  content?: Loc<string>;
}

const BODY = (lang: string) =>
  `${lang}[]{ ..., _type=="image" => { ..., "url": asset->url }, _type=="modelBlock" => { ..., "src": file.asset->url } }`;

const posts = await client.fetch<RawPost[]>(`*[_type=="post"]{
  _id, "slug": slug.current, "sections": sections[].kind,
  "cover": cover.asset->url,
  "models": models[]{ "src": file.asset->url, caption },
  "model": model.asset->url,
  "body": body{ "en": ${BODY("en")}, "zhTW": ${BODY("zhTW")} },
  content
}`);

const ORDER = ["cover", "body", "models"];

function toMarkdown(post: RawPost, lang: "en" | "zhTW"): string {
  const picked = (post.sections ?? []).filter((s): s is string =>
    ORDER.includes(s ?? ""),
  );
  const order = [...new Set([...picked, ...ORDER])];
  const models = post.models?.length
    ? post.models
    : post.model
      ? [{ src: post.model, caption: null }]
      : [];
  const parts: string[] = [];
  for (const section of order) {
    if (section === "cover" && post.cover) parts.push(`![](${post.cover})`);
    if (section === "body") {
      const md = ptToMarkdown(post.body?.[lang]);
      if (md) parts.push(md);
    }
    if (section === "models") {
      for (const m of models) {
        if (!m.src) continue;
        const caption = (m.caption?.[lang] || m.caption?.en || "").trim();
        parts.push(`![${caption.replace(/[[\]]/g, "")}](${m.src})`);
      }
    }
  }
  return parts.join("\n\n");
}

let changed = 0;
for (const post of posts) {
  if (post.content?.en?.trim() || post.content?.zhTW?.trim()) {
    console.log(`略過（已有 Markdown）：${post.slug ?? post._id}`);
    continue;
  }
  const en = toMarkdown(post, "en");
  const zhTW = toMarkdown(post, "zhTW");
  if (!en && !zhTW) {
    console.log(`略過（沒有內容）：${post.slug ?? post._id}`);
    continue;
  }
  console.log(`\n=== ${post.slug ?? post._id} (${post._id}) ===`);
  console.log(`--- 中文 ---\n${zhTW || "（空白，網站會改用英文）"}`);
  console.log(`--- English ---\n${en || "（空白）"}`);
  if (write) {
    await client
      .patch(post._id)
      .set({ content: { _type: "localeMarkdown", en, zhTW } })
      .commit();
  }
  changed++;
}

console.log(
  write
    ? `\n完成：已寫入 ${changed} 篇。`
    : `\n試跑：${changed} 篇會被轉換。確認沒問題後加上 --write 再跑一次。`,
);
