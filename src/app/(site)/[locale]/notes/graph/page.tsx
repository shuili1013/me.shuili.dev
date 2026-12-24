import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { GraphView } from "@/components/notes/NotesViews";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const dict = await getDictionary(locale);
  return { title: `${dict.notes.graph} · ${dict.notes.title}` };
}

export default async function NotesGraphPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <GraphView scope="public" locale={locale} />;
}
