import { FORWARD } from "./vt";
import { ClipIcon, FileIcon } from "./icons";
import Link from "next/link";
import { MarkdownAsync, type Components } from "react-markdown";
import rehypeShiki from "@shikijs/rehype";
import type { ShikiTransformer } from "shiki";
import remarkGfm from "remark-gfm";
import type { Element, ElementContent } from "hast";
import {
  headingId,
  isModelUrl,
  isPdfUrl,
  isSanityFileUrl,
  MISSING_NOTE_HREF,
  sizedImageUrl,
} from "@/sanity/markdown";
import { CopyButton } from "./CopyButton";
import { ModelViewer, type ModelLabels } from "./ModelViewer";

// Post / note body written as Markdown in the Studio (GitHub-flavoured; raw
// HTML is not rendered).
// - `![caption](file.glb)`, or a .glb link alone on its line → 3D viewer
// - other images → full width
// - a link to a PDF alone on its line → embedded PDF viewer; add `#card` to
//   the URL (….pdf#card) for a compact box instead
// - a link to another uploaded file alone on its line → download card
// - links to MISSING_NOTE_HREF (unresolved [[wikilinks]]) → greyed-out text

export interface FileLabels {
  open: string;
  download: string;
  pdfFallback: string;
  missingNote: string;
  copyCode: string;
  copied: string;
}

// Syntax highlighting (Shiki, at build time). Both themes are emitted as CSS
// variables; globals.css picks one by the site's light/dark class.
const SHIKI_OPTIONS = {
  themes: { light: "github-light", dark: "github-dark" },
  defaultColor: false as const,
  lazy: true,
  defaultLanguage: "text",
  fallbackLanguage: "text",
  transformers: [
    {
      name: "code-meta",
      // Keep the language and ```lang title="…" for the code block header.
      pre(node) {
        node.properties["data-lang"] = this.options.lang;
        const raw = (this.options.meta as { __raw?: string } | undefined)?.__raw ?? "";
        const m = raw.match(/title=(?:"([^"]*)"|'([^']*)')/);
        if (m) node.properties["data-title"] = m[1] ?? m[2];
      },
    } satisfies ShikiTransformer,
  ],
};

const LANG_NAMES: Record<string, string> = {
  js: "JS", javascript: "JS", ts: "TS", typescript: "TS", tsx: "TSX", jsx: "JSX",
  py: "PY", python: "PY", sh: "SH", bash: "SH", shell: "SH", zsh: "SH",
  c: "C", cpp: "C++", "c++": "C++", cs: "C#", csharp: "C#", java: "JAVA",
  go: "GO", rust: "RUST", rs: "RUST", html: "HTML", css: "CSS", json: "JSON",
  yaml: "YAML", yml: "YAML", md: "MD", markdown: "MD", sql: "SQL",
};

const isBlank = (n: ElementContent) => n.type === "text" && !n.value.trim();

const textOf = (n: ElementContent): string =>
  n.type === "text"
    ? n.value
    : n.type === "element"
      ? n.children.map(textOf).join("")
      : "";

/** A paragraph that is just one link: its href and text. */
function soloLink(p: Element | undefined) {
  const kids = (p?.children ?? []).filter((n) => !isBlank(n));
  const [only] = kids;
  if (kids.length !== 1 || only.type !== "element" || only.tagName !== "a") {
    return null;
  }
  return { href: String(only.properties?.href ?? ""), text: textOf(only).trim() };
}

const fileName = (url: string) =>
  decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() ?? url);

function PdfEmbed({ src, name, labels }: { src: string; name: string; labels: FileLabels }) {
  return (
    <figure className="my-6 overflow-hidden rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between gap-4 border-b border-border px-3 py-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <FileIcon className="h-3.5 w-3.5 text-accent" />
          <span className="truncate">{name}</span>
        </span>
        <a
          href={src}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 text-muted underline-offset-4 hover:text-foreground hover:underline"
        >
          {labels.open} ↗
        </a>
      </div>
      <object data={`${src}#view=FitH`} type="application/pdf" className="h-[70vh] w-full">
        <p className="p-4 text-sm text-muted">
          {labels.pdfFallback}{" "}
          <a href={src} target="_blank" rel="noreferrer" className="underline underline-offset-4">
            {labels.open}
          </a>
        </p>
      </object>
    </figure>
  );
}

/** Compact box for a PDF (`…pdf#card`): click to open, plus a download link. */
function PdfCard({ src, name, labels }: { src: string; name: string; labels: FileLabels }) {
  return (
    <div className="my-3 flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-[border-color,translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-lg hover:shadow-black/10">
      <span
        aria-hidden
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded border border-accent/50 text-[10px] font-bold text-accent"
      >
        PDF
      </span>
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="min-w-0 flex-1 truncate transition-colors hover:text-accent"
      >
        {name}
      </a>
      <a
        href={`${src}?dl=${encodeURIComponent(name)}`}
        className="shrink-0 text-muted transition-colors hover:text-accent"
      >
        {labels.download} ↓
      </a>
    </div>
  );
}

function FileCard({ src, name, labels }: { src: string; name: string; labels: FileLabels }) {
  return (
    <a
      href={`${src}${src.includes("?") ? "&" : "?"}dl=${encodeURIComponent(name)}`}
      className="my-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-[border-color,translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-lg hover:shadow-black/10"
    >
      <span className="flex min-w-0 items-center gap-2">
        <ClipIcon className="h-3.5 w-3.5 text-accent" />
        <span className="truncate">{name}</span>
      </span>
      <span className="shrink-0 text-muted">{labels.download} ↓</span>
    </a>
  );
}

function Model({
  src,
  caption,
  labels,
}: {
  src: string;
  caption?: string;
  labels: ModelLabels;
}) {
  return (
    <figure>
      <ModelViewer src={src} labels={labels} />
      {caption && (
        <figcaption className="-mt-4 mb-6 text-center text-sm text-muted">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

function heading(
  Tag: "h2" | "h3" | "h4",
  className: string,
  seen: Map<string, number>,
): Components["h2"] {
  return function Heading({ node, children }) {
    const base = headingId(node ? node.children.map(textOf).join("") : "");
    // Repeated headings get -2, -3… so every TOC entry has its own anchor.
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n > 1 ? `${base}-${n}` : base;
    return (
      <Tag id={id || undefined} className={`scroll-mt-20 ${className}`}>
        {children}
      </Tag>
    );
  };
}

function components(modelLabels: ModelLabels, fileLabels: FileLabels): Components {
  const seen = new Map<string, number>();
  return {
    p: ({ node, children }) => {
      const solo = soloLink(node);
      if (solo && isModelUrl(solo.href)) {
        // EasyMDE-style links show the file name; don't use that as a caption.
        const caption = isModelUrl(solo.text) ? "" : solo.text;
        return <Model src={solo.href} caption={caption} labels={modelLabels} />;
      }
      if (solo && isPdfUrl(solo.href)) {
        // `[name](….pdf#card)` → compact box instead of the embedded viewer.
        const [url, hash] = solo.href.split("#");
        if (hash === "card") {
          return (
            <PdfCard src={url} name={solo.text || fileName(url)} labels={fileLabels} />
          );
        }
        return (
          <PdfEmbed
            src={solo.href}
            name={solo.text || fileName(solo.href)}
            labels={fileLabels}
          />
        );
      }
      if (solo && isSanityFileUrl(solo.href)) {
        return (
          <FileCard
            src={solo.href}
            name={solo.text || fileName(solo.href)}
            labels={fileLabels}
          />
        );
      }
      // Images / models render as blocks, which can't sit inside a <p>.
      const hasMedia = node?.children.some(
        (n) => n.type === "element" && n.tagName === "img",
      );
      if (hasMedia) return <div className="my-4">{children}</div>;
      return <p className="my-4 leading-7 text-foreground/90">{children}</p>;
    },
    img: ({ src, alt, title }) => {
      const url = typeof src === "string" ? src : "";
      if (!url) return null;
      if (isModelUrl(url)) {
        return <Model src={url} caption={alt || title} labels={modelLabels} />;
      }
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={sizedImageUrl(url)}
          alt={alt ?? ""}
          title={title}
          loading="lazy"
          data-reveal="self"
          className="my-6 w-full rounded-lg border border-border"
        />
      );
    },
    h1: heading("h2", "mt-12 mb-4 text-2xl font-bold", seen),
    h2: heading("h2", "mt-10 mb-3 text-xl font-semibold", seen),
    h3: heading("h3", "mt-8 mb-2 text-lg font-semibold", seen),
    h4: heading("h4", "mt-6 mb-2 font-semibold", seen),
    blockquote: ({ children }) => (
      <blockquote className="my-4 border-l-2 border-accent/60 pl-4 text-muted">
        {children}
      </blockquote>
    ),
    ul: ({ children, className }) => (
      <ul
        className={
          className?.includes("contains-task-list")
            ? "my-4 space-y-1 text-foreground/90"
            : "my-4 list-disc space-y-1 pl-6 text-foreground/90"
        }
      >
        {children}
      </ul>
    ),
    ol: ({ children, start }) => (
      <ol
        start={start}
        className="my-4 list-decimal space-y-1 pl-6 text-foreground/90"
      >
        {children}
      </ol>
    ),
    li: ({ children }) => <li className="leading-7">{children}</li>,
    hr: () => <hr className="my-8 border-border" />,
    strong: ({ children }) => (
      <strong className="font-semibold text-foreground">{children}</strong>
    ),
    del: ({ children }) => <del className="text-muted">{children}</del>,
    pre: ({ node, children, className, style }) => {
      // Set by the Shiki transformer above (raw "data-*" keys, not camelCase).
      const props = (node?.properties ?? {}) as Record<string, unknown>;
      const lang = String(props["data-lang"] ?? props.dataLang ?? "text");
      const title = String(props["data-title"] ?? props.dataTitle ?? "");
      const code = node ? node.children.map(textOf).join("").replace(/\n$/, "") : "";
      const badge = lang === "text" ? "" : (LANG_NAMES[lang.toLowerCase()] ?? lang.toUpperCase());
      return (
        <figure className="code-block my-5 overflow-hidden rounded-lg border border-border bg-card">
          <figcaption className="flex items-center justify-between gap-3 border-b border-border px-3 py-1.5 text-xs text-muted">
            <span className="truncate font-semibold text-foreground/80">{title}</span>
            <span className="flex shrink-0 items-center gap-2">
              {badge && (
                <span className="rounded border border-border px-1.5 py-px text-[10px] tracking-wide">
                  {badge}
                </span>
              )}
              <CopyButton
                text={code}
                ariaLabel={fileLabels.copyCode}
                copiedLabel={fileLabels.copied}
                className="rounded p-1 hover:bg-foreground/10 hover:text-foreground"
              />
            </span>
          </figcaption>
          <pre
            className={`${className ?? ""} overflow-x-auto p-4 text-[13px] leading-6`}
            style={style}
          >
            {children}
          </pre>
        </figure>
      );
    },
    code: ({ children, className }) => (
      <code
        className={`code-font rounded bg-foreground/10 px-1.5 py-0.5 text-[0.85em] ${className ?? ""}`}
      >
        {children}
      </code>
    ),
    table: ({ children }) => (
      <div className="my-6 overflow-x-auto">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    ),
    th: ({ children, style }) => (
      <th
        style={style}
        className="border-b border-border px-3 py-2 text-left font-semibold"
      >
        {children}
      </th>
    ),
    td: ({ children, style }) => (
      <td style={style} className="border-b border-border px-3 py-2">
        {children}
      </td>
    ),
    a: ({ href = "#", children }) =>
      href === MISSING_NOTE_HREF ? (
        <span title={fileLabels.missingNote} className="cursor-help text-muted">
          {children}
        </span>
      ) : href.startsWith("/") || href.startsWith("#") ? (
        <Link
          href={href}
          transitionTypes={href.startsWith("/") ? FORWARD : undefined}
          className="underline decoration-accent/60 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
        >
          {children}
        </Link>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-accent/60 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
        >
          {children}
        </a>
      ),
  };
}

export async function MarkdownBody({
  markdown,
  modelLabels,
  fileLabels,
}: {
  markdown: string;
  modelLabels: ModelLabels;
  fileLabels: FileLabels;
}) {
  return (
    <MarkdownAsync
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeShiki, SHIKI_OPTIONS]]}
      components={components(modelLabels, fileLabels)}
    >
      {markdown}
    </MarkdownAsync>
  );
}
