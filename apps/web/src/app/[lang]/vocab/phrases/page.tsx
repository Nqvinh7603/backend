import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { PhraseBrowser } from "@/features/vocab/phrase-browser";
import { VocabFallback } from "@/features/vocab/vocab-controls";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab/phrases">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  return pageMetadata({ locale: lang, path: "/vocab/phrases/", title: `${text.tabs.phrases}: ${text.title}`, description: text.phrasesLead, siteName: getStrings(lang).siteTitle });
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
      <Suspense fallback={<VocabFallback locale={lang} kind="phrases" stages={vocabStageOptions(lang)} />}>
        <PhraseBrowser locale={lang} stages={vocabStageOptions(lang)} />
      </Suspense>
    </PageBody>
  );
}
