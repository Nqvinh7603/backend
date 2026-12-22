import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { LevelTestHome } from "@/features/level-test/level-test-home";
import { getQuickTest } from "@/features/level-test/server/quick";
import { levelTestStrings } from "@/features/level-test/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = levelTestStrings(lang);
  return { ...pageMetadata({ locale: lang, path: "/level-test/", title: t.title, description: t.metaDescription, siteName: getStrings(lang).siteTitle }), robots: { index: false, follow: false } };
}

// Kiểm tra trình độ Java backend (v2, 09/12/2026): chưa ra mắt (proxy 404 cho ai không có cờ levelTest, không lập chỉ mục).
// Trang tĩnh; đề, giờ, chấm điểm đều ở API (features/level-test).
export default async function LevelTestPage({ params }: PageProps<"/[lang]/level-test">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="max-w-[72rem]">
      <LevelTestHome locale={lang} hasQuick={(await getQuickTest(lang)) !== null} />
    </PageBody>
  );
}
