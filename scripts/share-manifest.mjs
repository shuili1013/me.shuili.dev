// Runs after `next build`: writes functions/_shares.json, which the Pages
// Function in functions/[locale]/s/ uses to check share-link PINs.
//
//   { secret, shares: { <shareKey>: { salt, hash } } }
//
// PINs are stored only as salted SHA-256 hashes, and the file is bundled into
// the Function (never served as a static file). `secret` signs the unlock
// cookie; it's new on every build, so a rebuild simply asks for the PIN again.
// Without SANITY_READ_TOKEN there are no shares and the file is still written,
// so the Function always compiles.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@sanity/client";

try {
  for (const line of readFileSync(".env.local", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
} catch {}

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ?? process.env.SANITY_STUDIO_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET ?? "production";
const token = process.env.SANITY_READ_TOKEN;

const shares = {};
if (projectId && token) {
  const client = createClient({
    projectId,
    dataset,
    token,
    apiVersion: "2025-01-01",
    useCdn: false,
    perspective: "published",
  });
  const rows = await client.fetch(
    `*[_type == "note" && _id in path("private.**") && shareEnabled == true && defined(shareKey)]{ shareKey, sharePin }`,
  );
  for (const { shareKey, sharePin } of rows) {
    if (!/^[a-z0-9]{6,32}$/.test(shareKey ?? "") || !/^\d{4}$/.test(sharePin ?? "")) continue;
    const salt = randomBytes(16).toString("hex");
    const hash = createHash("sha256").update(`${salt}:${sharePin}`).digest("hex");
    shares[shareKey] = { salt, hash };
  }
}

mkdirSync("functions", { recursive: true });
writeFileSync(
  "functions/_shares.json",
  JSON.stringify({ secret: randomBytes(32).toString("hex"), shares }),
);
console.log(`[share-manifest] ${Object.keys(shares).length} shared note(s)`);
