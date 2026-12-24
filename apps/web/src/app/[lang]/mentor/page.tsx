import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MentorPage } from "@/features/mentor/mentor-page";
import { MENTOR_PATH } from "@/features/mentor/paths";
import { mentorStrings } from "@/features/mentor/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/mentor">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = mentorStrings(lang);
  return pageMetadata({ locale: lang, path: MENTOR_PATH, title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: `/card/mentor/${lang}`, alt: t.metaTitle } });
}

// Mentor 1:1 (features/mentor): trang tĩnh, công khai.
export default async function MentorRoute({ params }: PageProps<"/[lang]/mentor">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <MentorPage locale={lang} />;
}
