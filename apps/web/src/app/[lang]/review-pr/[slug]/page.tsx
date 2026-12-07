import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewWorkspace } from "@/features/review-pr/review-workspace";
import { reviewStrings } from "@/features/review-pr/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/review-pr/[slug]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: reviewStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Bài nằm ở API và chỉ chủ site mở được (proxy đã chặn người khác), slug chỉ biết lúc mở: dựng khi có request, như
// /me/projects/[id]. Đề và kết quả chấm đi qua API bằng phiên của người xem.
export const instant = false;

export default async function ReviewPrExercisePage({ params }: PageProps<"/[lang]/review-pr/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  return <ReviewWorkspace slug={slug} locale={lang} />;
}
