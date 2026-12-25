import Link from "next/link";
import { LockIcon } from "@/components/icons";
import { ViewTransition } from "react";
import { BACK, FORWARD, vtName } from "@/components/vt";
import { notFound } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { headingId } from "@/sanity/markdown";
import {
  buildAiPrompt,
  getNoteIndex,
  getSharedIndex,
  localGraph,
  noteAsMarkdown,
  resolveWikilinks,
  type Note,
  type NoteIndex,
  type NoteScope,
} from "@/sanity/notes";
import { MarkdownBody } from "@/components/MarkdownBody";
import { fileLabels } from "@/components/labels";
import { Scramble } from "@/components/Scramble";
import { CopyButton } from "@/components/CopyButton";
import { AiCopyButton } from "./AiCopyButton";
import { NoteToc } from "./NoteToc";
import { ReadingModeToggle } from "./ReadingModeToggle";
import { ShareButton } from "./ShareButton";
import { LinkPreviews, type NotePreview } from "./LinkPreviews";
import { NoteGraph } from "./NoteGraph";
import { GraphSwitcher } from "./GraphSwitcher";
import { NotesList, type NoteListItem } from "./NotesList";

// Shared by /notes (public) and /notes/private (everything, behind a login).
// `scope` decides which notes exist as far as a page is concerned, so public
// pages never mention, link to, or graph private notes.

const base = (scope: NoteScope) =>
  scope === "all" ? "/notes/private" : "/notes";

function modelLabels(dict: Dictionary) {
  return {
    loading: dict.common.modelLoading,
    error: dict.common.modelError,
    hint: dict.common.modelHint,
    zoomHint: dict.common.modelZoomHint,
    zoomIn: dict.common.modelZoomIn,
    zoomOut: dict.common.modelZoomOut,
    reset: dict.common.modelReset,
  };
}

/** Markdown → plain-ish text for search. */
const plain = (md: string) =>
  md
    .replace(/!?\[\[([^\]|#]+)[^\]]*\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|-]+/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 5000);

export async function NotesIndexView({
  scope,
  locale,
}: {
  scope: NoteScope;
  locale: Locale;
}) {
  const [dict, index] = await Promise.all([
    getDictionary(locale),
    getNoteIndex(scope),
  ]);
  const items: NoteListItem[] = index.notes.map((n) => ({
    title: n.title,
    path: n.path,
    summary: n.summary,
    tags: n.tags,
    aliases: n.aliases,
    updatedAt: n.updatedAt,
    isPrivate: n.isPrivate,
    searchText: [n.title, ...n.aliases, n.summary, ...n.tags, plain(n.content)]
      .join(" ")
      .toLowerCase(),
  }));

  return (
    <section className="mx-auto w-full max-w-2xl px-6 py-10">
      <div className="flex items-baseline justify-between gap-4">
        <Scramble
          as="h1"
          text={dict.notes.title}
          className="block text-2xl font-bold sm:text-3xl"
        />
        {index.notes.length > 0 && (
          <Link
            href={`/${locale}${base(scope)}/graph/`}
            transitionTypes={FORWARD}
            className="shrink-0 text-sm text-muted underline-offset-4 hover:text-foreground hover:underline"
          >
            {dict.notes.graph} →
          </Link>
        )}
      </div>
      <p className="mt-2 mb-8 text-muted">{dict.notes.subtitle}</p>
      <NotesList
        notes={items}
        locale={locale}
        labels={{
          search: dict.notes.search,
          all: dict.notes.all,
          empty: dict.notes.empty,
          noResults: dict.notes.noResults,
          private: dict.notes.private,
        }}
      />
    </section>
  );
}

export async function NoteView({
  scope,
  locale,
  slug,
}: {
  scope: NoteScope;
  locale: Locale;
  slug: string;
}) {
  const index = await getNoteIndex(scope);
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {}
  const note = index.bySlug.get(slug) ?? index.bySlug.get(decoded);
  // Public notes live at /notes/<slug>, private ones only at /notes/private/<slug>.
  if (!note || note.isPrivate !== (scope === "all")) notFound();
  return <NoteArticle index={index} note={note} locale={locale} backHref={`/${locale}${base(scope)}/`} />;
}

/** A private note opened through its share link (/<locale>/s/<key>/, PIN-gated). */
export async function SharedNoteView({ locale, shareKey }: { locale: Locale; shareKey: string }) {
  const shared = await getSharedIndex(shareKey);
  if (!shared) notFound();
  return <NoteArticle index={shared.index} note={shared.note} locale={locale} backHref={null} />;
}

async function NoteArticle({
  index,
  note,
  locale,
  backHref,
}: {
  index: NoteIndex;
  note: Note;
  locale: Locale;
  /** "← 所有筆記" target, or null to hide it (shared links). */
  backHref: string | null;
}) {
  const [dict, prompt] = await Promise.all([
    getDictionary(locale),
    buildAiPrompt(index, note, locale),
  ]);
  const markdown = resolveWikilinks(
    note.content,
    index.notes,
    (n, heading) =>
      `/${locale}${n.path}/${heading ? `#${headingId(heading)}` : ""}`,
  );
  const byId = new Map(index.notes.map((n) => [n.id, n]));
  const backlinks = (index.incoming.get(note.id) ?? []).map((id) =>
    byId.get(id)!,
  );
  const local = localGraph(index, note.id);

  // Hover previews for every note this page links to (body + backlinks).
  const previews: Record<string, NotePreview> = {};
  for (const id of [...(index.outgoing.get(note.id) ?? []), ...(index.incoming.get(note.id) ?? [])]) {
    const n = byId.get(id);
    if (!n) continue;
    previews[`/${locale}${n.path}/`] = {
      title: n.title,
      tags: n.tags,
      summary: n.summary,
      excerpt: plain(n.content).slice(0, 280),
    };
  }

  const toolButton =
    "border border-border px-3 py-1.5 text-sm text-muted hover:border-accent/60 hover:text-accent";

  return (
    <div className="note-reading relative mx-auto w-full max-w-2xl px-6 py-10">
      <article id="note-article">
        {backHref && (
        <Link
          href={backHref}
          transitionTypes={BACK}
          className="text-sm text-muted transition-colors hover:text-foreground"
        >
          {dict.notes.back}
        </Link>
        )}

        <header className="mt-6 mb-2">
          {/* On a shared link, the PIN page's heading (named share-title too)
              glides into this title after unlocking (cross-document view
              transition, see globals.css). */}
          <div
            className="w-fit"
            style={backHref === null ? { viewTransitionName: "share-title" } : undefined}
          >
            <ViewTransition name={vtName("note", note.path)} share="morph">
              <Scramble
                as="h1"
                text={note.title}
                className="block w-fit text-2xl font-bold sm:text-3xl"
              />
            </ViewTransition>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {note.isPrivate && (
              <span className="inline-flex items-center gap-1.5">
                <LockIcon className="h-3 w-3" />
                {dict.notes.private}
              </span>
            )}
            <time dateTime={note.updatedAt}>
              {dict.notes.updated} {note.updatedAt.slice(0, 10)}
            </time>
            {note.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
          {note.summary && <p className="mt-3 text-muted">{note.summary}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <ReadingModeToggle
              label={dict.notes.readingMode}
              className={toolButton}
            />
            <AiCopyButton
              prompt={prompt}
              labels={{
                copy: dict.notes.copyForAi,
                copied: dict.notes.copied,
                failed: dict.notes.copyFailed,
              }}
              className={toolButton}
            />
            <CopyButton
              text={noteAsMarkdown(index, note, locale)}
              label={dict.notes.copyMarkdown}
              copiedLabel={dict.notes.copiedMarkdown}
              className={toolButton}
            />
            <ShareButton
              labels={{ share: dict.notes.share, copied: dict.notes.linkCopied }}
              className={toolButton}
            />
          </div>
        </header>

        <div
          id="note-body"
          className="mt-6"
          style={backHref === null ? { viewTransitionName: "share-body" } : undefined}
        >
          <MarkdownBody
            markdown={markdown}
            modelLabels={modelLabels(dict)}
            fileLabels={fileLabels(dict)}
          />
        </div>

        <hr className="my-10 border-border" />

        {local.links.length > 0 && (
          <section data-reveal="self" className="mb-10">
            <h2 className="mb-3 text-sm font-semibold text-muted">
              {dict.notes.localGraph}
            </h2>
            <NoteGraph
              data={local}
              locale={locale}
              currentId={note.id}
              labelsAlways
              className="h-72 w-full border border-border bg-card"
            />
          </section>
        )}

        <section>
          <h2 className="mb-3 text-sm font-semibold text-muted">
            {dict.notes.backlinks}
            {backlinks.length > 0 && ` (${backlinks.length})`}
          </h2>
          {backlinks.length === 0 ? (
            <p className="text-sm text-muted">{dict.notes.noBacklinks}</p>
          ) : (
            <ul data-reveal="children" className="space-y-2">
              {backlinks.map((n) => (
                <li key={n.id}>
                  <Link
                    href={`/${locale}${n.path}/`}
                    transitionTypes={FORWARD}
                    className="underline decoration-accent/60 underline-offset-4 transition-colors hover:text-accent"
                  >
                    {n.title}
                  </Link>
                  {n.summary && (
                    <span className="ml-2 text-sm text-muted">
                      — {n.summary}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </article>

      <LinkPreviews containerId="note-article" previews={previews} />

      {/* Left gutter on wide screens: headings of this note. */}
      <aside className="absolute top-0 right-full mr-10 hidden h-full w-52 pt-10 xl:block">
        <div className="sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
          <NoteToc
            key={note.id}
            containerId="note-body"
            title={dict.notes.toc}
          />
        </div>
      </aside>
    </div>
  );
}

export async function GraphView({
  scope,
  locale,
}: {
  scope: NoteScope;
  locale: Locale;
}) {
  const [dict, index] = await Promise.all([
    getDictionary(locale),
    getNoteIndex(scope),
  ]);
  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-10">
      <Link
        href={`/${locale}${base(scope)}/`}
        transitionTypes={BACK}
        className="text-sm text-muted transition-colors hover:text-foreground"
      >
        {dict.notes.back}
      </Link>
      <div className="mt-6 mb-4 flex items-baseline justify-between gap-4">
        <Scramble
          as="h1"
          text={dict.notes.graph}
          className="block text-2xl font-bold sm:text-3xl"
        />
        <p className="text-xs text-muted">{dict.notes.graphHint}</p>
      </div>
      {index.notes.length === 0 ? (
        <p className="text-muted">{dict.notes.empty}</p>
      ) : (
        <GraphSwitcher
          data={index.graph}
          locale={locale}
          className="h-[70vh] w-full border border-border bg-card"
        />
      )}
    </section>
  );
}

/** Slugs to pre-render; output: "export" rejects an empty list. */
export async function noteSlugs(scope: NoteScope): Promise<{ slug: string }[]> {
  const index = await getNoteIndex(scope);
  const slugs = index.notes
    .filter((n) => (scope === "all" ? n.isPrivate : !n.isPrivate))
    .map((n) => ({ slug: n.slug }));
  return slugs.length ? slugs : [{ slug: "__placeholder__" }];
}
