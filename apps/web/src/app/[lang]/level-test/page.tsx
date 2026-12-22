import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { LevelTestHome } from "@/features/level-test/level-test-home";
import { getQuickTest } from "@/features/level-test/server/quick";
import { getPublicPlans } from "@/features/pro/server/plans";
import { isMaxPlan } from "@/features/pro/types";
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
  // Giá đang bán có gói Max = Max đã ra mắt: thẻ gói thứ ba có sẵn trong HTML, không chen vào sau (xô trang ~0.09 ở màn rộng).
  const [quick, plans] = await Promise.all([getQuickTest(lang), getPublicPlans(lang)]);
  return (
    <PageBody className="max-w-[72rem]">
      <LevelTestHome locale={lang} hasMax={plans?.some(isMaxPlan) ?? false} quickAreas={new Set(quick?.map((question) => question.area)).size} />
    </PageBody>
  );
}
