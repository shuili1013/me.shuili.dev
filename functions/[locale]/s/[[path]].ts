// Cloudflare Pages Function guarding /<locale>/s/<key>/… — private notes shared
// by link. The page files are static (built from Sanity), but every request
// for them goes through here first:
//   - unknown key → 404
//   - valid unlock cookie → the static page / its data files
//   - otherwise → a small PIN form; POSTing the right 4 digits sets a session
//     cookie (gone when the browser closes) and reloads the page
// Wrong guesses are rate-limited per visitor and per link with the KV
// namespace bound as SHARE_LIMIT (Pages → Settings → Bindings). Without that
// binding nothing can be unlocked, so a missing setup fails closed.
// PIN hashes come from functions/_shares.json, written at build time by
// scripts/share-manifest.mjs.

import manifest from "../../_shares.json";

interface KV {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

interface Env {
  SHARE_LIMIT?: KV;
}

interface Context {
  request: Request;
  env: Env;
  next: () => Promise<Response>;
}

interface Manifest {
  secret: string;
  shares: Record<string, { salt: string; hash: string }>;
}

const { secret, shares } = manifest as Manifest;

const MAX_PER_VISITOR = 5; // wrong PINs per visitor per link…
const VISITOR_WINDOW = 15 * 60; // …in 15 minutes
const MAX_PER_LINK = 30; // wrong PINs per link from everyone…
const LINK_WINDOW = 60 * 60; // …in an hour

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

async function hmac(text: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}

function cookie(request: Request, name: string) {
  for (const part of (request.headers.get("Cookie") ?? "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i) === name) return part.slice(i + 1);
  }
  return null;
}

/** Constant-time string comparison. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

const TEXT = {
  "zh-TW": {
    title: "需要密碼",
    prompt: "這篇筆記需要密碼才能查看，請輸入分享者給你的 4 位數密碼。",
    submit: "開啟",
    wrong: (left: number) => `密碼不正確，還可以再試 ${left} 次。`,
    locked: "嘗試次數太多，請 15 分鐘後再試。",
    notReady: "分享功能尚未設定完成，請聯絡分享者。",
    notFound: "找不到這個分享連結，可能已經關閉或重新產生了。",
  },
  en: {
    title: "Password required",
    prompt: "This note is protected. Enter the 4-digit PIN you were given.",
    submit: "Open",
    wrong: (left: number) => `Wrong PIN. ${left} attempt${left === 1 ? "" : "s"} left.`,
    locked: "Too many attempts. Try again in 15 minutes.",
    notReady: "Sharing isn't set up yet. Please contact the person who shared this.",
    notFound: "This share link doesn't exist. It may have been turned off or replaced.",
  },
};

function page(locale: keyof typeof TEXT, body: string, status: number) {
  const t = TEXT[locale];
  return new Response(
    `<!doctype html><html lang="${locale}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${t.title}</title>
<style>
:root{--bg:#f6f6f4;--fg:#1a1a1a;--muted:#6b6b6b;--border:#dcdcd8;--card:#fff;--accent:#8a6100}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0b;--fg:#e6e6e6;--muted:#808080;--border:#242424;--card:#121212;--accent:#fbe1a4}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);
font:14px/1.6 ui-monospace,"Noto Sans TC","PingFang TC","Microsoft JhengHei",monospace;-webkit-font-smoothing:antialiased}
main{width:min(360px,calc(100vw - 48px));animation:in .3s cubic-bezier(.22,1,.36,1)}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
h1{font-size:20px;margin:0 0 8px}p{margin:0 0 20px;color:var(--muted)}
form{display:flex;gap:8px}
input{flex:1;min-width:0;padding:10px 12px;font:inherit;font-size:20px;letter-spacing:.5em;text-align:center;background:var(--card);color:var(--fg);border:1px solid var(--border);outline:none}
input:focus{border-color:var(--accent)}
button{padding:0 16px;font:inherit;background:transparent;color:var(--fg);border:1px solid var(--border);cursor:pointer}
button:hover{border-color:var(--accent);color:var(--accent)}
.err{margin:12px 0 0;color:#e5484d}
@media (prefers-reduced-motion:reduce){main{animation:none}}
</style></head><body><main>${body}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_HEADERS } },
  );
}

function form(locale: keyof typeof TEXT, error = "", allowInput = true) {
  const t = TEXT[locale];
  return `<h1>🔒 ${t.title}</h1><p>${t.prompt}</p>${
    allowInput
      ? `<form method="post"><input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" autofocus required aria-label="PIN"><button>${t.submit}</button></form>`
      : ""
  }${error ? `<p class="err" role="alert">${error}</p>` : ""}`;
}

export async function onRequest({ request, env, next }: Context): Promise<Response> {
  const url = new URL(request.url);
  const [, rawLocale, , key = ""] = url.pathname.split("/");
  const locale: keyof typeof TEXT = rawLocale === "en" ? "en" : "zh-TW";
  const t = TEXT[locale];
  const share = Object.prototype.hasOwnProperty.call(shares, key) ? shares[key] : undefined;
  if (!share) return page(locale, `<h1>${t.title}</h1><p>${t.notFound}</p>`, 404);

  const cookieName = `share_${key}`;
  const token = await hmac(`${key}:${share.hash}`);
  const presented = cookie(request, cookieName);
  if (presented && same(presented, token)) {
    const res = await next();
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(PRIVATE_HEADERS)) out.headers.set(k, v);
    return out;
  }

  if (request.method !== "POST") return page(locale, form(locale), 401);

  const kv = env.SHARE_LIMIT;
  if (!kv) return page(locale, form(locale, t.notReady, false), 503);

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const visitorKey = `v:${key}:${await sha256(ip)}`;
  const linkKey = `l:${key}`;
  const [visitorFails, linkFails] = await Promise.all([
    kv.get(visitorKey).then(Number),
    kv.get(linkKey).then(Number),
  ]);
  if (visitorFails >= MAX_PER_VISITOR || linkFails >= MAX_PER_LINK) {
    return page(locale, form(locale, t.locked, false), 429);
  }

  const pin = String((await request.formData()).get("pin") ?? "");
  const ok = /^\d{4}$/.test(pin) && same(await sha256(`${share.salt}:${pin}`), share.hash);
  if (ok) {
    await kv.delete(visitorKey);
    return new Response(null, {
      status: 303,
      headers: {
        Location: url.pathname,
        // No Expires / Max-Age: a session cookie, gone when the browser closes.
        "Set-Cookie": `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        ...PRIVATE_HEADERS,
      },
    });
  }

  await Promise.all([
    kv.put(visitorKey, String(visitorFails + 1), { expirationTtl: VISITOR_WINDOW }),
    kv.put(linkKey, String(linkFails + 1), { expirationTtl: LINK_WINDOW }),
  ]);
  const left = MAX_PER_VISITOR - visitorFails - 1;
  return left > 0
    ? page(locale, form(locale, t.wrong(left)), 401)
    : page(locale, form(locale, t.locked, false), 429);
}
