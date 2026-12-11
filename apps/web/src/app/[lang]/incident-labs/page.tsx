import { notFound, redirect } from "next/navigation";
import { incidentLabsListHref } from "@/features/incident-labs/gate";
import { isLocale } from "@/lib/i18n";

// Danh sách Sự cố production đã gộp vào Bài tập (tab Sự cố production, 11/12/2026). Proxy đã 404 người không qua cổng
// và chuyển hướng người qua cổng trước khi tới đây; trang này chỉ là lưới an toàn.
export default async function IncidentLabsPage({ params }: PageProps<"/[lang]/incident-labs">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  redirect(incidentLabsListHref(lang));
}
