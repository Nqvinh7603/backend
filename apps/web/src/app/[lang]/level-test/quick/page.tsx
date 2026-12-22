import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { QuickTest } from "@/features/level-test/quick-test";
import { quickStrings } from "@/features/level-test/quick-strings";
import { getQuickTest } from "@/features/level-test/server/quick";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test/quick">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = quickStrings(lang);
  return { ...pageMetadata({ locale: lang, path: "/level-test/quick/", title: t.title, description: t.metaDescription, siteName: getStrings(lang).siteTitle }), robots: { index: false, follow: false } };
}

// Bài thử nhanh cho khách (features/level-test/quick.ts): trang tĩnh, 8 câu free đi kèm trang, chấm ngay trong trình duyệt.
export default async function QuickLevelTestPage({ params }: PageProps<"/[lang]/level-test/quick">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const questions = await getQuickTest(lang);
  if (!questions) notFound();
  return (
    <PageBody className="max-w-[44rem]">
      <QuickTest locale={lang} questions={questions} />
    </PageBody>
  );
}
