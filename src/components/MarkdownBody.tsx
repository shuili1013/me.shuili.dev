import Link from "next/link";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Element, ElementContent } from "hast";
import { isModelUrl, sizedImageUrl } from "@/sanity/markdown";
import { ModelViewer, type ModelLabels } from "./ModelViewer";

// Post body written as Markdown in the Studio (GitHub-flavoured; raw HTML is
// not rendered). `![caption](file.glb)` — or a .glb link alone on its line —
// becomes a 3D viewer; other images render full width.

const isBlank = (n: ElementContent) => n.type === "text" && !n.value.trim();

const textOf = (n: ElementContent): string =>
  n.type === "text"
    ? n.value
    : n.type === "element"
      ? n.children.map(textOf).join("")
      : "";

/** A paragraph that is just one link to a .glb / .gltf file. */
function soloModelLink(p: Element | undefined) {
  const kids = (p?.children ?? []).filter((n) => !isBlank(n));
  const [only] = kids;
  if (kids.length !== 1 || only.type !== "element" || only.tagName !== "a") {
    return null;
  }
  const href = String(only.properties?.href ?? "");
  if (!isModelUrl(href)) return null;
  const text = textOf(only).trim();
  // EasyMDE-style links show the file name; don't use that as a caption.
  return { src: href, caption: isModelUrl(text) ? "" : text };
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

function components(modelLabels: ModelLabels): Components {
  return {
    p: ({ node, children }) => {
      const model = soloModelLink(node);
      if (model) return <Model {...model} labels={modelLabels} />;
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
    h1: ({ children }) => (
      <h2 className="mt-12 mb-4 text-2xl font-bold">{children}</h2>
    ),
    h2: ({ children }) => (
      <h2 className="mt-10 mb-3 text-xl font-semibold">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="mt-8 mb-2 text-lg font-semibold">{children}</h3>
    ),
    h4: ({ children }) => (
      <h4 className="mt-6 mb-2 font-semibold">{children}</h4>
    ),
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
      href.startsWith("/") || href.startsWith("#") ? (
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
}: {
  markdown: string;
  modelLabels: ModelLabels;
}) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components(modelLabels)}>
      {markdown}
    </Markdown>
  );
}
