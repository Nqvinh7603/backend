import { notFound, redirect } from "next/navigation";
import { reviewPrListHref } from "@/features/review-pr/gate";
import { isLocale } from "@/lib/i18n";

// Danh sách Review PR đã gộp vào Bài tập (tab Review PR, 08/12/2026). Proxy đã 404 người không qua cổng và chuyển hướng
// người qua cổng trước khi tới đây; trang này chỉ là lưới an toàn.
export default async function ReviewPrPage({ params }: PageProps<"/[lang]/review-pr">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  redirect(reviewPrListHref(lang));
}
