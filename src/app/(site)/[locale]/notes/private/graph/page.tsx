import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { privateNotesEnabled } from "@/sanity/notes";
import { GraphView } from "@/components/notes/NotesViews";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = await getDictionary(locale);
  return {
    title: `${dict.notes.graph} · ${dict.notes.private}`,
    robots: { index: false, follow: false },
  };
}

export default async function PrivateNotesGraphPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || !privateNotesEnabled) notFound();
  return <GraphView scope="all" locale={locale} />;
}
