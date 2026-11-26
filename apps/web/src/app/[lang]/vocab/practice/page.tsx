import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { VocabPractice } from "@/features/vocab/vocab-practice";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab/practice">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  return { title: `${text.tabs.practice}: ${text.title}`, description: text.lead };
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
      <VocabPractice locale={lang} stages={vocabStageOptions(lang)} />
    </PageBody>
  );
}
