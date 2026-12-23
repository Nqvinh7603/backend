import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { ResultScreen, ResultSkeleton } from "@/features/level-test/result-screen";
import { levelTestStrings } from "@/features/level-test/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test/result">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: `${levelTestStrings(lang).resultEyebrow}: ${levelTestStrings(lang).title}`, robots: { index: false, follow: false } } : {};
}

// Kết quả của một bài (?id=<mã>), chỉ chủ bài xem được (API kiểm). Mã đọc ở trình duyệt nên nằm trong Suspense.
export default async function LevelTestResultPage({ params }: PageProps<"/[lang]/level-test/result">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="max-w-[72rem]">
      <PageHeader title={levelTestStrings(lang).title} />
      <Suspense fallback={<ResultSkeleton label={levelTestStrings(lang).loading} />}>
        <ResultScreen locale={lang} />
      </Suspense>
    </PageBody>
  );
}
