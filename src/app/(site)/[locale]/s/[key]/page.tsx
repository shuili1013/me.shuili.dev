import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getSharedIndex, getSharedNotes } from "@/sanity/notes";
import { SharedNoteView } from "@/components/notes/NotesViews";

// A private note shared by link. These pages are only reachable through the
// Cloudflare Pages Function in functions/[locale]/s/, which asks for the
// note's 4-digit PIN first (see SETUP.md).

type Props = { params: Promise<{ locale: string; key: string }> };

export async function generateStaticParams() {
  const keys = (await getSharedNotes()).map((n) => ({ key: n.shareKey! }));
  return keys.length ? keys : [{ key: "__placeholder__" }];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const shared = await getSharedIndex(key);
  return {
    title: shared?.note.title,
    robots: { index: false, follow: false },
  };
}

export default async function SharedNotePage({ params }: Props) {
  const { locale, key } = await params;
  if (!isLocale(locale)) notFound();
  return <SharedNoteView locale={locale} shareKey={key} />;
}
