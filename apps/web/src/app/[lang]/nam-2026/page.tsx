import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { yearStrings } from "@/features/year-2026/strings";
import { yearImagePath } from "@/features/year-2026/year";
import { YearGame } from "@/features/year-2026/year-game";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/nam-2026">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = yearStrings(lang);
  return {
    ...pageMetadata({ locale: lang, path: "/nam-2026/", title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: yearImagePath(lang, "og", null), alt: t.metaTitle } }),
    robots: { index: false, follow: true },
  };
}

// Trò cuối năm "Năm 2026 của dân backend" (features/year-2026): trang tĩnh, công khai, chưa gắn vào menu hay sitemap (NOINDEX_PREFIXES).
// overflow-x-clip: thẻ bay ra khỏi cột không được làm trang cuộn ngang.
export default async function Year2026Page({ params }: PageProps<"/[lang]/nam-2026">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="overflow-x-clip px-4 py-3 sm:px-8 sm:py-8">
      <YearGame locale={lang} />
    </div>
  );
}
