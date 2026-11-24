import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmailSettings } from "@/features/account/email-settings";
import { ComingSoon } from "@/features/shell/coming-soon";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.progress } : {};
}

export default async function ProgressPage({ params }: PageProps<"/[lang]/me">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <>
      <ComingSoon locale={lang} title={getStrings(lang).web.menu.progress} />
      <EmailSettings locale={lang} />
    </>
  );
}
