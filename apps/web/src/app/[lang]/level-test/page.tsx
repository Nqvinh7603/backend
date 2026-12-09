import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getTopicQuizzes } from "@/features/interview/server/catalog";
import { LevelTestHome, type SampleQuestion } from "@/features/level-test/level-test-home";
import { levelTestStrings } from "@/features/level-test/strings";
import { questionCardId } from "@/features/progress/question-ids";
import { getStrings, isLocale, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = levelTestStrings(lang);
  return { ...pageMetadata({ locale: lang, path: "/level-test/", title: t.title, description: t.metaDescription, siteName: getStrings(lang).siteTitle }), robots: { index: false, follow: false } };
}

// Câu mẫu cho khách (câu free, đáp án vốn công khai ở tab Trắc nghiệm): HashMap, không có thì câu free đầu tiên của Java core.
async function sample(locale: Locale): Promise<SampleQuestion | null> {
  const preferred = (await getTopicQuizzes(locale, "collections-dsa"))[questionCardId("hashmap-internals")];
  if (preferred) return { title: "HashMap", quiz: preferred };
  const fallback = Object.values(await getTopicQuizzes(locale, "java-core"))[0];
  return fallback ? { title: "Java core", quiz: fallback } : null;
}

// Kiểm tra trình độ Java backend (v2, 09/12/2026): chưa ra mắt (proxy 404 cho ai không có cờ levelTest, không lập chỉ mục).
// Trang tĩnh; đề, giờ, chấm điểm đều ở API (features/level-test).
export default async function LevelTestPage({ params }: PageProps<"/[lang]/level-test">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = levelTestStrings(lang);
  return (
    <PageBody className="max-w-[72rem]">
      <PageHeader eyebrow={t.eyebrow} title={t.title} lead={t.lead} />
      <LevelTestHome locale={lang} sample={await sample(lang)} />
    </PageBody>
  );
}
