import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { getVocabSummary, vocabStageOptions } from "@/features/vocab/server/vocab";
import { vocabStrings } from "@/features/vocab/strings";
import { TermBrowser } from "@/features/vocab/term-browser";
import { VocabFallback } from "@/features/vocab/vocab-controls";
import { VocabHeader } from "@/features/vocab/vocab-header";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";
import { definedTermSetJsonLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/json-ld";

export async function generateMetadata({ params }: PageProps<"/[lang]/vocab">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = vocabStrings(lang);
  return pageMetadata({ locale: lang, path: "/vocab/", title: text.title, description: text.lead, siteName: getStrings(lang).siteTitle });
}

// Từ vựng, Thuật ngữ: A–Z, tìm theo thuật ngữ, nghĩa hay câu ví dụ, lọc theo chặng lộ trình.
// Trang chỉ nhận số đếm và danh sách chặng; cả bộ từ vựng tải từ /vocab/data/ phía trình duyệt.
export default async function VocabTermsPage({ params }: PageProps<"/[lang]/vocab">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const summary = await getVocabSummary();
  return (
    <PageBody className="max-w-[60rem]">
      <JsonLd data={definedTermSetJsonLd(lang, { name: vocabStrings(lang).title, description: vocabStrings(lang).lead, path: "/vocab/" })} />
      <VocabHeader locale={lang} active="terms" terms={summary.terms} phrases={summary.phrases} />
      <Suspense fallback={<VocabFallback locale={lang} kind="terms" stages={vocabStageOptions(lang)} />}>
        <TermBrowser locale={lang} stages={vocabStageOptions(lang)} />
      </Suspense>
    </PageBody>
  );
}
