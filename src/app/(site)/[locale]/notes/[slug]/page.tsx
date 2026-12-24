import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getNoteIndex } from "@/sanity/notes";
import { NoteView, noteSlugs } from "@/components/notes/NotesViews";

type Props = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return noteSlugs("public");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const note = (await getNoteIndex("public")).bySlug.get(decodeURIComponent(slug));
  return note ? { title: note.title, description: note.summary || undefined } : {};
}

export default async function NotePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  return <NoteView scope="public" locale={locale} slug={slug} />;
}
