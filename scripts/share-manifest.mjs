// Runs after `next build`: writes functions/_shares.json, which the Pages
// Function in functions/[locale]/s/ uses to check share-link PINs.
//
//   { secret, font, shares: { <shareKey>: { salt, hash, title } } }
//
// `font` is Cubic 11 cut down to just the characters the PIN page can show
// (its UI text, the shared notes' titles, digits and the scramble glyphs),
// base64 woff2 inlined into the page, so the pixel font is there from the
// first paint. `title` is only sent after the right PIN (for the unlock
// animation).
//
// PINs are stored only as salted SHA-256 hashes, and the file is bundled into
// the Function (never served as a static file). `secret` signs the unlock
// cookie. Both are derived from SHARE_SECRET (or, if unset, the read token),
// so they stay the same across builds: a rebuild doesn't log anyone out, while
// changing a PIN or the link does.
// Without SANITY_READ_TOKEN there are no shares and the file is still written,
// so the Function always compiles.
import { createHash, createHmac, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import subsetFont from "subset-font";
import { createClient } from "@sanity/client";

try {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? process.env.SANITY_STUDIO_PROJECT_ID;
const dataset =
  process.env.NEXT_PUBLIC_SANITY_DATASET ?? process.env.SANITY_STUDIO_DATASET ?? "production";
const token = process.env.SANITY_READ_TOKEN;

// Stable secret: SHARE_SECRET if set, else derived from the (secret) token.
const secret = process.env.SHARE_SECRET
  ? createHash("sha256").update(`share-secret:${process.env.SHARE_SECRET}`).digest("hex")
  : token
    ? createHash("sha256").update(`share-secret:${projectId}:${token}`).digest("hex")
    : randomBytes(32).toString("hex");

const shares = {};
const log = (msg) => console.log(`[share-manifest] ${msg}`);
if (!projectId) log("no Sanity project id — skipping");
else if (!token) log("SANITY_READ_TOKEN is not set — no shared notes");
else {
  const client = createClient({
    projectId,
    dataset,
    token,
    apiVersion: "2025-01-01",
    useCdn: false,
    perspective: "published",
  });
  try {
    // Diagnostics: what can this token see?
    const seen = await client.fetch(`{
      "privateNotes": count(*[_type == "note" && _id in path("private.**")]),
      "sharing": count(*[_type == "note" && _id in path("private.**") && shareEnabled == true]),
    }`);
    log(`token sees ${seen.privateNotes} private note(s), ${seen.sharing} with sharing on`);
    const rows = await client.fetch(
      `*[_type == "note" && _id in path("private.**") && shareEnabled == true && defined(shareKey)]{ _id, shareKey, sharePin, title }`,
    );
    for (const { _id, shareKey, sharePin, title } of rows) {
      if (!/^[a-z0-9]{6,32}$/.test(shareKey ?? "")) {
        log(`skip ${_id}: invalid share link key`);
        continue;
      }
      if (!/^\d{4}$/.test(sharePin ?? "")) {
        log(`skip ${_id}: PIN is not 4 digits`);
        continue;
      }
      const salt = createHmac("sha256", secret).update(`salt:${shareKey}`).digest("hex").slice(0, 32);
      const hash = createHash("sha256").update(`${salt}:${sharePin}`).digest("hex");
      shares[shareKey] = { salt, hash, title: (title ?? "").trim() };
    }
  } catch (e) {
    log(`could not read from Sanity (${e.statusCode ?? ""} ${e.message}) — no shared notes`);
  }
}

// Pixel-font subset for the PIN page: every character in the Function's
// source (its UI strings), the titles, ASCII and the scramble glyphs.
let font = "";
try {
  const source = readFileSync("functions/[locale]/s/[[path]].ts", "utf8");
  let ascii = "";
  for (let c = 32; c < 127; c++) ascii += String.fromCharCode(c);
  const chars = new Set(
    source + ascii + "…，。、（）｜：" + Object.values(shares).map((s) => s.title).join(""),
  );
  const woff2 = await subsetFont(readFileSync("src/fonts/Cubic_11.woff2"), [...chars].join(""), {
    targetFormat: "woff2",
  });
  font = woff2.toString("base64");
  log(`font subset ${(woff2.length / 1024).toFixed(1)} KB`);
} catch (e) {
  log(`font subset failed (${e.message}) — the page will load /fonts/Cubic_11.woff2`);
}

mkdirSync("functions", { recursive: true });
writeFileSync("functions/_shares.json", JSON.stringify({ secret, font, shares }));
log(`${Object.keys(shares).length} shared note(s): ${Object.keys(shares).join(", ") || "-"}`);
