import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getNoteIndex, privateNotesEnabled } from "@/sanity/notes";
import { NoteView, noteSlugs } from "@/components/notes/NotesViews";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateStaticParams() {
  if (!privateNotesEnabled) return [{ slug: "__placeholder__" }];
  return noteSlugs("all");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !privateNotesEnabled) return {};
  const note = (await getNoteIndex("all")).bySlug.get(decodeURIComponent(slug));
  return note
    ? { title: note.title, robots: { index: false, follow: false } }
    : {};
}

export default async function PrivateNotePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || !privateNotesEnabled) notFound();
  return <NoteView scope="all" locale={locale} slug={slug} />;
}
