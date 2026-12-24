import { Geist, Geist_Mono, Noto_Sans_TC } from "next/font/google";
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

// Noto Sans TC — the notes' 閱讀模式 (plain font instead of the pixel font).
// Google Fonts splits it by unicode-range, so only the characters on the page
// are downloaded, and nothing at all unless reading mode is on.
const notoSansTC = Noto_Sans_TC({
  variable: "--font-reading",
  weight: ["400", "700"],
  display: "swap",
  preload: false,
});

export const fontVariables = `${cubic.variable} ${geistSans.variable} ${geistMono.variable} ${zeroXProto.variable} ${notoSansTC.variable}`;

// No-flash theme init. Lives in the root layout (which is NOT re-rendered when
// switching locale), so the <script> is never reconciled on the client → no
// React-19 "script tag while rendering" warning. Default dark unless the user
// picked light. Also sets <html lang> from the URL on first paint.
export const themeScript = `(function(){try{var e=document.documentElement;var t=localStorage.getItem('theme');var d=t!=='light';e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';var l=location.pathname.split('/')[1];if(l==='zh-TW'||l==='en')e.lang=l;if(localStorage.getItem('reading')==='1')e.classList.add('reading');}catch(_){}})();`;
