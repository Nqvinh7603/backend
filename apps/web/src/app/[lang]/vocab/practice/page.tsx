import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { VocabPractice } from "@/features/vocab/vocab-practice";
import { VocabFallback } from "@/features/vocab/vocab-controls";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab/practice">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  // Màn ôn thẻ (nội dung tải phía trình duyệt): không lập chỉ mục, nhưng vẫn cho máy tìm kiếm đi theo link.
  const meta = pageMetadata({ locale: lang, path: "/vocab/practice/", title: `${text.tabs.practice}: ${text.title}`, description: text.practice.lead, siteName: getStrings(lang).siteTitle });
  return { ...meta, robots: { index: false, follow: true } };
}

// Từ vựng, Ôn tập: thẻ thuật ngữ theo hộp Leitner (khoá vocab-<term> trong kho tiến độ).
// Trang chỉ nhận số đếm và danh sách chặng; cả bộ từ vựng tải từ /vocab/data/ phía trình duyệt.
export default async function VocabPracticePage({ params }: PageProps<"/[lang]/vocab/practice">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const summary = await getVocabSummary();
  return (
    <PageBody className="max-w-[60rem]">
      <VocabHeader locale={lang} active="practice" terms={summary.terms} phrases={summary.phrases} />
      <Suspense fallback={<VocabFallback locale={lang} kind="practice" stages={vocabStageOptions(lang)} />}>
        <VocabPractice locale={lang} stages={vocabStageOptions(lang)} />
      </Suspense>
    </PageBody>
  );
}
