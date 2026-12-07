import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewList } from "@/features/review-pr/review-list";
import { reviewStrings } from "@/features/review-pr/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/review-pr">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: reviewStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Review PR do AI viết: chưa ra mắt, proxy trả 404 cho mọi người trừ phiên có cờ reviewPr (features/review-pr/gate.ts).
// Danh sách và tiến độ tải ở trình duyệt bằng phiên của người xem.
export default async function ReviewPrPage({ params }: PageProps<"/[lang]/review-pr">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <ReviewList locale={lang} />;
}
