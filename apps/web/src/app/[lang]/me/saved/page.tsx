import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/features/shell/coming-soon";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/saved">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.saved } : {};
}

export default async function SavedPage({ params }: PageProps<"/[lang]/me/saved">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <ComingSoon locale={lang} title={getStrings(lang).web.menu.saved} />;
}
