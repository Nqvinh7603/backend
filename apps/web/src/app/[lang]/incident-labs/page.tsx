import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabList } from "@/features/incident-labs/lab-list";
import { incidentStrings } from "@/features/incident-labs/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/incident-labs">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: incidentStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Sự cố production: chưa ra mắt, proxy trả 404 cho mọi người trừ phiên có cờ incidentLabs (features/incident-labs/gate.ts).
// Danh sách và tiến độ tải ở trình duyệt bằng phiên của người xem.
export default async function IncidentLabsPage({ params }: PageProps<"/[lang]/incident-labs">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <LabList locale={lang} />;
}
