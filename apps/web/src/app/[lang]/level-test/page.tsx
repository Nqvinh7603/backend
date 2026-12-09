import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { LevelTestScreen } from "@/features/level-test/level-test-screen";
import { levelTestStrings } from "@/features/level-test/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = levelTestStrings(lang);
  return pageMetadata({ locale: lang, path: "/level-test/", title: t.title, description: t.metaDescription, siteName: getStrings(lang).siteTitle });
}

// Kiểm tra trình độ Java backend (09/12/2026, lead magnet): công khai, không cần đăng ký, vào sitemap (mục menu chính).
// Trang tĩnh; đề, chấm điểm và kết quả đều ở phía trình duyệt + API (features/level-test).
export default async function LevelTestPage({ params }: PageProps<"/[lang]/level-test">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = levelTestStrings(lang);
  return (
    <PageBody className="max-w-[60rem]">
      <PageHeader title={t.title} lead={t.lead} />
      <LevelTestScreen locale={lang} />
    </PageBody>
  );
}
