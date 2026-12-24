import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";

// Shared by the site root layout and global-not-found.

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

// Cubic 11 — Traditional-Chinese pixel font (also covers Latin/ASCII). OFL.
const cubic = localFont({
  src: "../fonts/Cubic_11.woff2",
  variable: "--font-cubic",
  weight: "400",
  display: "swap",
});

// 0xProto — code blocks and inline code. OFL (see src/fonts/0xProto-OFL.txt).
const zeroXProto = localFont({
  src: [
    { path: "../fonts/0xProto-Regular.woff2", weight: "400", style: "normal" },
    { path: "../fonts/0xProto-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-code",
  display: "swap",
});

export const fontVariables = `${cubic.variable} ${geistSans.variable} ${geistMono.variable} ${zeroXProto.variable}`;

// No-flash theme init. Lives in the root layout (which is NOT re-rendered when
// switching locale), so the <script> is never reconciled on the client → no
// React-19 "script tag while rendering" warning. Default dark unless the user
// picked light. Also sets <html lang> from the URL on first paint.
// Noto Sans TC for the notes' 閱讀模式, loaded from Google Fonts only once
// reading mode is on (not via next/font: its ~200 unicode-range slices break
// the Turbopack build). The browser then fetches just the slices it needs.
export const READING_FONT_URL =
  "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;700&display=swap";
const loadReadingFont = `function(){if(!document.getElementById('reading-font')){var k=document.createElement('link');k.id='reading-font';k.rel='stylesheet';k.href='${READING_FONT_URL}';document.head.appendChild(k);}}`;

export const themeScript = `(function(){window.__loadReadingFont=${loadReadingFont};try{var e=document.documentElement;var t=localStorage.getItem('theme');var d=t!=='light';e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';var l=location.pathname.split('/')[1];if(l==='zh-TW'||l==='en')e.lang=l;if(localStorage.getItem('reading')==='1'){e.classList.add('reading');window.__loadReadingFont();}}catch(_){}})();`;
