import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { PRACTICE_SAMPLES, type PracticeSample } from "@/features/access/gate";
import { SAMPLE_TITLES } from "@/features/practice/samples/content";
import { SamplePage } from "@/features/practice/samples/sample-page";
import { sampleStrings } from "@/features/practice/samples/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

const isSample = (kind: string): kind is PracticeSample => (PRACTICE_SAMPLES as readonly string[]).includes(kind);

export function generateStaticParams() {
  return PRACTICE_SAMPLES.map((kind) => ({ kind }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/sample/[kind]">): Promise<Metadata> {
  const { lang, kind } = await params;
  if (!isLocale(lang) || !isSample(kind)) return {};
  return pageMetadata({ locale: lang, path: `/practice/sample/${kind}/`, title: SAMPLE_TITLES[kind][lang], description: sampleStrings(lang).lead[kind], siteName: getStrings(lang).siteTitle });
}

// Bài mẫu mở cho mọi người của Review PR, Sự cố production và AWS lab (features/practice/samples). Trang tĩnh.
export default async function PracticeSamplePage({ params }: PageProps<"/[lang]/practice/sample/[kind]">) {
  const { lang, kind } = await params;
  if (!isLocale(lang) || !isSample(kind)) notFound();
  return (
    <PageBody>
      <SamplePage locale={lang} kind={kind} />
    </PageBody>
  );
}
