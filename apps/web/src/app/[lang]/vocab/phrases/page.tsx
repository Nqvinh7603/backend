import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { PhraseBrowser } from "@/features/vocab/phrase-browser";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab/phrases">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  return { title: `${text.tabs.phrases}: ${text.title}`, description: text.lead };
}

// Từ vựng, Câu mẫu: câu nói nguyên văn khi phỏng vấn, nhóm theo chặng.
// Trang chỉ nhận số đếm và danh sách chặng; cả bộ từ vựng tải từ /vocab/data/ phía trình duyệt.
export default async function VocabPhrasesPage({ params }: PageProps<"/[lang]/vocab/phrases">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const summary = await getVocabSummary();
  return (
    <PageBody className="max-w-[60rem]">
      <VocabHeader locale={lang} active="phrases" terms={summary.terms} phrases={summary.phrases} />
      <PhraseBrowser locale={lang} stages={vocabStageOptions(lang)} />
    </PageBody>
  );
}
