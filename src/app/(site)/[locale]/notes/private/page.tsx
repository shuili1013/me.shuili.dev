import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { privateNotesEnabled } from "@/sanity/notes";
import { NotesIndexView } from "@/components/notes/NotesViews";

// Everything under /notes/private must sit behind Cloudflare Access — see
// SETUP.md. Nothing is generated here unless NOTES_PRIVATE=1.

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = await getDictionary(locale);
  return {
    title: `${dict.notes.private} · ${dict.notes.title}`,
    robots: { index: false, follow: false },
  };
}

export default async function PrivateNotesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || !privateNotesEnabled) notFound();
  return <NotesIndexView scope="all" locale={locale} />;
}
