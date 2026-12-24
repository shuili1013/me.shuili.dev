import Link from "next/link";
import Markdown, { type Components } from "react-markdown";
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
import { ModelViewer, type ModelLabels } from "./ModelViewer";

// Post / note body written as Markdown in the Studio (GitHub-flavoured; raw
// HTML is not rendered).
// - `![caption](file.glb)`, or a .glb link alone on its line → 3D viewer
// - other images → full width
// - a link to a PDF alone on its line → embedded PDF viewer
// - a link to another uploaded file alone on its line → download card
// - links to MISSING_NOTE_HREF (unresolved [[wikilinks]]) → greyed-out text

export interface FileLabels {
  open: string;
  download: string;
  pdfFallback: string;
  missingNote: string;
}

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
        <span className="truncate">📄 {name}</span>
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

function FileCard({ src, name, labels }: { src: string; name: string; labels: FileLabels }) {
  return (
    <a
      href={`${src}${src.includes("?") ? "&" : "?"}dl=${encodeURIComponent(name)}`}
      className="my-4 flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-colors hover:border-foreground/40"
    >
      <span className="truncate">📎 {name}</span>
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

function heading(Tag: "h2" | "h3" | "h4", className: string): Components["h2"] {
  return function Heading({ node, children }) {
    const id = headingId(node ? node.children.map(textOf).join("") : "");
    return (
      <Tag id={id || undefined} className={`scroll-mt-20 ${className}`}>
        {children}
      </Tag>
    );
  };
}

function components(modelLabels: ModelLabels, fileLabels: FileLabels): Components {
  return {
    p: ({ node, children }) => {
      const solo = soloLink(node);
      if (solo && isModelUrl(solo.href)) {
        // EasyMDE-style links show the file name; don't use that as a caption.
        const caption = isModelUrl(solo.text) ? "" : solo.text;
        return <Model src={solo.href} caption={caption} labels={modelLabels} />;
      }
      if (solo && isPdfUrl(solo.href)) {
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
          className="my-6 w-full rounded-lg border border-border"
        />
      );
    },
    h1: heading("h2", "mt-12 mb-4 text-2xl font-bold"),
    h2: heading("h2", "mt-10 mb-3 text-xl font-semibold"),
    h3: heading("h3", "mt-8 mb-2 text-lg font-semibold"),
    h4: heading("h4", "mt-6 mb-2 font-semibold"),
    blockquote: ({ children }) => (
      <blockquote className="my-4 border-l-2 border-border pl-4 text-muted">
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
    pre: ({ children }) => (
      <pre className="my-4 overflow-x-auto rounded-lg border border-border bg-foreground/5 p-4 text-sm leading-6 [&_code]:bg-transparent [&_code]:p-0">
        {children}
      </pre>
    ),
    code: ({ children, className }) => (
      <code
        className={`rounded bg-foreground/10 px-1.5 py-0.5 text-[0.85em] ${className ?? ""}`}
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
        <Link href={href} className="underline underline-offset-4">
          {children}
        </Link>
      ) : (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-4 hover:text-muted"
        >
          {children}
        </a>
      ),
  };
}

export function MarkdownBody({
  markdown,
  modelLabels,
  fileLabels,
}: {
  markdown: string;
  modelLabels: ModelLabels;
  fileLabels: FileLabels;
}) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      components={components(modelLabels, fileLabels)}
    >
      {markdown}
    </Markdown>
  );
}
