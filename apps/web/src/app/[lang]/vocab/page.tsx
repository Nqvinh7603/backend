import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { TermBrowser } from "@/features/vocab/term-browser";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  return { title: text.title, description: text.lead };
}

// Từ vựng, Thuật ngữ: A–Z, tìm theo thuật ngữ, nghĩa hay câu ví dụ, lọc theo chặng lộ trình.
// Trang chỉ nhận số đếm và danh sách chặng; cả bộ từ vựng tải từ /vocab/data/ phía trình duyệt.
export default async function VocabTermsPage({ params }: PageProps<"/[lang]/vocab">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const summary = await getVocabSummary();
  return (
    <PageBody className="max-w-[60rem]">
      <VocabHeader locale={lang} active="terms" terms={summary.terms} phrases={summary.phrases} />
      <TermBrowser locale={lang} stages={vocabStageOptions(lang)} />
    </PageBody>
  );
}
