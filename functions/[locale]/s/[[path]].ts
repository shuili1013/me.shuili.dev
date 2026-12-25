// Cloudflare Pages Function guarding /<locale>/s/<key>/… — private notes shared
// by link. The page files are static (built from Sanity), but every request
// for them goes through here first:
//   - unknown key → 404
//   - valid unlock cookie → the static page / its data files
//   - otherwise → the PIN page (four boxes). The page posts the PIN with
//     fetch and gets JSON back; without JavaScript a plain form post works too.
//     The right PIN sets a session cookie (gone when the browser closes).
// Wrong guesses are rate-limited per visitor and per link with the KV
// namespace bound as SHARE_LIMIT (Pages → Settings → Bindings). Without that
// binding nothing can be unlocked, so a missing setup fails closed.
// PIN hashes come from functions/_shares.json, written at build time by
// scripts/share-manifest.mjs. Hashes and the cookie secret are stable across
// builds, so a rebuild doesn't log people out; changing the PIN does.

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
  /** Base64 woff2: Cubic 11 subset for this page (see share-manifest.mjs). */
  font?: string;
  shares: Record<string, { salt: string; hash: string; title?: string }>;
}

const { secret, font, shares } = manifest as Manifest;

// Inlined subset: the pixel font is there from the first paint, no flash.
const FONT_SRC = font
  ? `url(data:font/woff2;base64,${font}) format("woff2")`
  : `url(/fonts/Cubic_11.woff2) format("woff2")`;

const MAX_PER_VISITOR = 5; // wrong PINs per visitor per link, then…
const VISITOR_LOCK = 15 * 60; // …locked for 15 minutes
const MAX_PER_LINK = 30; // wrong PINs per link from everyone, then…
const LINK_LOCK = 60 * 60; // …locked for an hour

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
    prompt: "這篇筆記受密碼保護，請輸入分享者給你的 4 位數密碼。",
    digit: (n: number) => `第 ${n} 位`,
    submit: "開啟",
    checking: "確認中…",
    correct: "密碼正確",
    wrong: (left: number) => `密碼不正確，還可以再試 ${left} 次`,
    locked: "嘗試次數太多，請稍後再試",
    lockedFor: "後可以再試",
    notReady: "分享功能尚未設定完成，請聯絡分享者",
    notFoundTitle: "找不到連結",
    notFound: "找不到這個分享連結，可能已經關閉或重新產生了。",
    network: "連線失敗，請再試一次",
    home: "回到首頁",
  },
  en: {
    title: "Password required",
    prompt: "This note is protected. Enter the 4-digit PIN you were given.",
    digit: (n: number) => `Digit ${n}`,
    submit: "Open",
    checking: "Checking…",
    correct: "Correct",
    wrong: (left: number) => `Wrong PIN, ${left} attempt${left === 1 ? "" : "s"} left`,
    locked: "Too many attempts. Please try again later",
    lockedFor: "until you can try again",
    notReady: "Sharing isn't set up yet. Please contact the person who shared this",
    notFoundTitle: "Link not found",
    notFound: "This share link doesn't exist. It may have been turned off or replaced.",
    network: "Connection failed, please try again",
    home: "Home",
  },
};
type Locale = keyof typeof TEXT;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Pixel-art padlock (12×12 grid), drawn in currentColor. */
const LOCK_ICON = `<svg class="icon" viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M4 1h4v1H4zM3 2h1v3H3zM8 2h1v3H8zM2 5h8v6H2zM5 7h2v2H5z"/><path fill="var(--bg)" d="M5 7h2v2H5z"/></svg>`;

const STYLE = `
@font-face{font-family:Cubic;src:${FONT_SRC};font-display:block}
@view-transition{navigation:auto}
h1{view-transition-name:share-title}
:root{--bg:#0b0b0b;--fg:#e6e6e6;--muted:#808080;--border:#2a2a2a;--card:#121212;--accent:#fbe1a4;--ok:#3fb950;--bad:#f85149;color-scheme:dark}
:root.light{--bg:#f6f6f4;--fg:#1a1a1a;--muted:#6b6b6b;--border:#dcdcd8;--card:#fff;--accent:#8a6100;--ok:#1a7f37;--bad:#cf222e;color-scheme:light}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:14px/1.6 Cubic,ui-monospace,monospace;-webkit-font-smoothing:none}
main{width:min(420px,calc(100vw - 48px));text-align:center;animation:in .35s cubic-bezier(.22,1,.36,1)}
body.leave main{animation:out .25s ease-in forwards}
@keyframes in{from{opacity:0;transform:translateY(10px)}}
@keyframes out{to{opacity:0;transform:translateY(-6px)}}
.brand{position:fixed;top:20px;left:24px;color:var(--fg);text-decoration:none;font-weight:700}
.brand:hover{color:var(--accent)}
.icon{width:36px;height:36px;color:var(--accent);margin-bottom:12px}
h1{font-size:22px;margin:0 0 6px}
p{margin:0;color:var(--muted)}
form{margin:28px 0 0}
.boxes{display:flex;justify-content:center;gap:12px}
.box{width:56px;height:68px;padding:0;text-align:center;font:inherit;font-size:28px;line-height:1;color:var(--fg);background:var(--card);border:2px solid var(--border);outline:none;caret-color:transparent;transition:border-color .15s,background-color .2s,color .2s,transform .15s}
.box:focus{border-color:var(--accent)}
.box.filled{border-color:var(--fg)}
.box:disabled{opacity:.45}
.boxes.busy .box{border-color:var(--muted)}
.boxes.ok .box{border-color:var(--ok);background:color-mix(in srgb,var(--ok) 18%,var(--card));color:var(--ok);transform:scale(1.04)}
.boxes.ok .box:nth-child(2){transition-delay:.04s}.boxes.ok .box:nth-child(3){transition-delay:.08s}.boxes.ok .box:nth-child(4){transition-delay:.12s}
.boxes.bad .box{border-color:var(--bad);background:color-mix(in srgb,var(--bad) 14%,var(--card));color:var(--bad)}
.boxes.shake{animation:shake .42s cubic-bezier(.36,.07,.19,.97)}
@keyframes shake{0%,100%{transform:none}15%{transform:translateX(-9px)}35%{transform:translateX(8px)}55%{transform:translateX(-7px)}75%{transform:translateX(5px)}}
.msg{min-height:1.6em;margin-top:16px;color:var(--muted)}
.home{margin-top:24px}.home a{color:var(--accent);text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--accent) 50%,transparent)}.home a:hover{border-color:var(--accent)}
.fade{transition:opacity .28s ease,transform .28s ease}
body.unlocking .fade{opacity:0;transform:translateY(6px)}
h1{display:inline-block;min-height:1.6em}
.msg.ok{color:var(--ok)}.msg.bad{color:var(--bad)}
.plain{display:flex;gap:8px;justify-content:center;margin-top:16px}
.plain input{width:120px;padding:8px;font:inherit;font-size:20px;letter-spacing:.4em;text-align:center;background:var(--card);color:var(--fg);border:2px solid var(--border)}
.plain button{padding:0 16px;font:inherit;background:transparent;color:var(--fg);border:2px solid var(--border);cursor:pointer}
.js .plain{display:none}
.nojs .boxes{display:none}
@media (prefers-reduced-motion:reduce){main,body.leave main,.boxes.shake{animation:none}.box{transition:none}}
`;

// Client behaviour: one digit per box, auto-advance, backspace / arrows /
// paste, submit when all four are filled.
const SCRIPT = (t: (typeof TEXT)[Locale]) => `
(function(){
  var T=${JSON.stringify({
    lockedFor: t.lockedFor,
    checking: t.checking,
    correct: t.correct,
    notReady: t.notReady,
    locked: t.locked,
    network: t.network,
    wrongA: t.wrong(0).split("0")[0],
    wrongB: t.wrong(0).split("0").slice(1).join("0"),
  }).replace(/</g, "\\u003c")};
  var d=document.documentElement;d.classList.replace('nojs','js');
  var boxes=[].slice.call(document.querySelectorAll('.box'));
  var wrap=document.querySelector('.boxes'),msg=document.querySelector('.msg');
  var busy=false,timer=null;
  function say(text,cls){msg.textContent=text||'';msg.className='msg fade'+(cls?' '+cls:'');}
  function value(){return boxes.map(function(b){return b.value}).join('');}
  function mark(){boxes.forEach(function(b){b.classList.toggle('filled',!!b.value)});}
  function reset(focus){boxes.forEach(function(b){b.value='';b.disabled=false});wrap.className='boxes';mark();if(focus)boxes[0].focus();}
  function lock(sec){
    boxes.forEach(function(b){b.disabled=true});clearInterval(timer);
    var end=Date.now()+sec*1000;
    (function tick(){var s=Math.max(0,Math.ceil((end-Date.now())/1000));
      if(!s){clearInterval(timer);say('');reset(true);return;}
      say(Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' '+T.lockedFor,'bad');})();
    timer=setInterval(function(){var s=Math.ceil((end-Date.now())/1000);
      if(s<=0){clearInterval(timer);say('');reset(true);}
      else say(Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' '+T.lockedFor,'bad');},1000);
  }
  function fail(text,sec){
    wrap.className='boxes bad shake';say(text,'bad');
    setTimeout(function(){ if(sec){wrap.classList.remove('shake');lock(sec);} else reset(true); },650);
  }
  // Right PIN: boxes go green, everything but the heading fades, the heading
  // scrambles into the note's title, then the note loads and (cross-document
  // view transition, h1 named share-title on both pages) the title glides to
  // its place at the top of the note.
  var CH='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!<>-_\\/[]{}=+*#';
  function scramble(el,text,ms,done){
    var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce||!text){el.textContent=text||el.textContent;done();return;}
    var start=null,len=text.length;
    function tick(now){if(start===null)start=now;var p=Math.min(1,(now-start)/ms),r=Math.floor(p*len),out='';
      for(var i=0;i<len;i++){var c=text[i];out+=(c===' '||i<r)?c:CH[Math.floor(Math.random()*CH.length)];}
      el.textContent=out;if(p<1)requestAnimationFrame(tick);else{el.textContent=text;done();}}
    requestAnimationFrame(tick);
  }
  function unlock(title){
    setTimeout(function(){
      document.body.classList.add('unlocking');
      scramble(document.querySelector('h1'),title,750,function(){
        try{sessionStorage.setItem('skip-scramble','1')}catch(e){}
        setTimeout(function(){location.replace(location.pathname)},180);
      });
    },420);
  }
  function submit(){
    if(busy)return;busy=true;wrap.className='boxes busy';say(T.checking);
    boxes.forEach(function(b){b.blur()});
    fetch(location.pathname,{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/x-www-form-urlencoded'},body:'pin='+value(),credentials:'same-origin'})
      .then(function(r){return r.json()})
      .then(function(j){busy=false;
        if(j.ok){wrap.className='boxes ok';say(T.correct,'ok');unlock(j.title||'');}
        else if(j.error==='notReady'){fail(T.notReady);}
        else if(j.lockedFor){fail(T.locked,j.lockedFor);}
        else{fail(T.wrongA+j.left+T.wrongB);}
      })
      .catch(function(){busy=false;wrap.className='boxes';say(T.network,'bad');});
  }
  boxes.forEach(function(b,i){
    b.addEventListener('input',function(){
      var v=b.value.replace(/\\D/g,'');
      if(v.length>1){fill(v,i);return;}
      b.value=v;mark();if(wrap.classList.contains('bad'))return;
      if(v&&i<3)boxes[i+1].focus();
      if(value().length===4)submit();
    });
    b.addEventListener('keydown',function(e){
      if(e.key==='Backspace'&&!b.value&&i>0){boxes[i-1].value='';boxes[i-1].focus();mark();e.preventDefault();}
      else if(e.key==='ArrowLeft'&&i>0){boxes[i-1].focus();e.preventDefault();}
      else if(e.key==='ArrowRight'&&i<3){boxes[i+1].focus();e.preventDefault();}
    });
    b.addEventListener('focus',function(){b.select()});
    b.addEventListener('paste',function(e){var v=(e.clipboardData||window.clipboardData).getData('text').replace(/\\D/g,'');if(v){e.preventDefault();fill(v,i);}});
  });
  function fill(v,from){
    for(var k=0;k<v.length&&from+k<4;k++)boxes[from+k].value=v[k];
    mark();var next=Math.min(3,from+v.length);boxes[next].focus();
    if(value().length===4)submit();
  }
  var lockedFor=Number(wrap.dataset.locked||0);
  if(lockedFor)lock(lockedFor);else boxes[0].focus();
})();`;

function page(locale: Locale, opts: { main: string; status: number; script?: boolean }) {
  const t = TEXT[locale];
  return new Response(
    `<!doctype html><html lang="${locale}" class="nojs"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(t.title)}</title>
${font ? "" : `<link rel="preload" href="/fonts/Cubic_11.woff2" as="font" type="font/woff2" crossorigin>
`}<script>try{if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')}catch(e){}</script>
<style>${STYLE}</style></head><body>
<a class="brand" href="/${locale}/">shuili</a>
<main>${opts.main}</main>
${opts.script ? `<script>${SCRIPT(t)}</script>` : ""}
</body></html>`,
    {
      status: opts.status,
      headers: { "Content-Type": "text/html; charset=utf-8", ...PRIVATE_HEADERS },
    },
  );
}

function pinPage(locale: Locale, status: number, message = "", lockedFor = 0) {
  const t = TEXT[locale];
  const boxes = [1, 2, 3, 4]
    .map(
      (n) =>
        `<input class="box" inputmode="numeric" pattern="[0-9]*" maxlength="1" ${
          n === 1 ? 'autocomplete="one-time-code"' : 'autocomplete="off"'
        } aria-label="${esc(t.digit(n))}">`,
    )
    .join("");
  return page(locale, {
    status,
    script: true,
    main: `<div class="fade">${LOCK_ICON}</div><h1>${esc(t.title)}</h1><p class="fade">${esc(t.prompt)}</p>
<form method="post" onsubmit="return false" class="fade">
  <div class="boxes" data-locked="${lockedFor}">${boxes}</div>
</form>
<form method="post" class="plain"><input name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required aria-label="PIN"><button>${esc(t.submit)}</button></form>
<p class="msg fade${message ? " bad" : ""}" role="status" aria-live="polite">${esc(message)}</p>`,
  });
}

interface Attempts {
  n: number;
  /** Epoch ms until which this visitor / link is locked. */
  until?: number;
}

const readAttempts = async (kv: KV, key: string): Promise<Attempts> => {
  try {
    return JSON.parse((await kv.get(key)) ?? "") as Attempts;
  } catch {
    return { n: 0 };
  }
};

export async function onRequest({ request, env, next }: Context): Promise<Response> {
  const url = new URL(request.url);
  const [, rawLocale, , key = ""] = url.pathname.split("/");
  const locale: Locale = rawLocale === "en" ? "en" : "zh-TW";
  const t = TEXT[locale];
  const wantsJson = (request.headers.get("Accept") ?? "").includes("application/json");
  const json = (body: object, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...PRIVATE_HEADERS },
    });

  const share = Object.prototype.hasOwnProperty.call(shares, key) ? shares[key] : undefined;
  if (!share) {
    if (wantsJson) return json({ ok: false, error: "notFound" }, 404);
    return page(locale, {
      status: 404,
      main: `<div>${LOCK_ICON}</div><h1>${esc(t.notFoundTitle)}</h1><p>${esc(t.notFound)}</p>
<p class="home"><a href="/${locale}/">${esc(t.home)}</a></p>`,
    });
  }

  const cookieName = `share_${key}`;
  const token = await hmac(`${key}:${share.hash}`);
  const presented = cookie(request, cookieName);
  if (presented && same(presented, token)) {
    const res = await next();
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(PRIVATE_HEADERS)) out.headers.set(k, v);
    return out;
  }

  const kv = env.SHARE_LIMIT;
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const visitorKey = `v:${key}:${await sha256(ip)}`;
  const linkKey = `l:${key}`;
  const now = Date.now();
  const lockLeft = (a: Attempts) => (a.until && a.until > now ? Math.ceil((a.until - now) / 1000) : 0);

  if (request.method !== "POST") {
    if (!kv) return pinPage(locale, 401);
    const [v, l] = await Promise.all([readAttempts(kv, visitorKey), readAttempts(kv, linkKey)]);
    const left = Math.max(lockLeft(v), lockLeft(l));
    return pinPage(locale, 401, left ? t.locked : "", left);
  }

  if (!kv) {
    return wantsJson ? json({ ok: false, error: "notReady" }, 503) : pinPage(locale, 503, t.notReady);
  }

  const [visitor, link] = await Promise.all([readAttempts(kv, visitorKey), readAttempts(kv, linkKey)]);
  const lockedFor = Math.max(lockLeft(visitor), lockLeft(link));
  if (lockedFor) {
    return wantsJson
      ? json({ ok: false, lockedFor }, 429)
      : pinPage(locale, 429, t.locked, lockedFor);
  }

  const form = await request.formData();
  const pin = String(form.get("pin") ?? "");
  const ok = /^\d{4}$/.test(pin) && same(await sha256(`${share.salt}:${pin}`), share.hash);

  if (ok) {
    await kv.delete(visitorKey);
    // No Expires / Max-Age: a session cookie, gone when the browser closes.
    const setCookie = `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax`;
    if (wantsJson) {
      return new Response(JSON.stringify({ ok: true, title: share.title ?? "" }), {
        headers: { "Content-Type": "application/json", "Set-Cookie": setCookie, ...PRIVATE_HEADERS },
      });
    }
    return new Response(null, {
      status: 303,
      headers: { Location: url.pathname, "Set-Cookie": setCookie, ...PRIVATE_HEADERS },
    });
  }

  // Wrong: count it, lock when over the limit.
  const v: Attempts = { n: visitor.n + 1 };
  if (v.n >= MAX_PER_VISITOR) v.until = now + VISITOR_LOCK * 1000;
  const l: Attempts = { n: link.n + 1 };
  if (l.n >= MAX_PER_LINK) l.until = now + LINK_LOCK * 1000;
  await Promise.all([
    kv.put(visitorKey, JSON.stringify(v), { expirationTtl: VISITOR_LOCK }),
    kv.put(linkKey, JSON.stringify(l), { expirationTtl: LINK_LOCK }),
  ]);
  const nowLocked = Math.max(lockLeft(v), lockLeft(l));
  const left = MAX_PER_VISITOR - v.n;
  if (wantsJson) {
    return json(nowLocked ? { ok: false, lockedFor: nowLocked } : { ok: false, left }, nowLocked ? 429 : 401);
  }
  return nowLocked
    ? pinPage(locale, 429, t.locked, nowLocked)
    : pinPage(locale, 401, t.wrong(left));
}
