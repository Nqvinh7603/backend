import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabConsole } from "@/features/incident-labs/lab-console";
import { incidentStrings } from "@/features/incident-labs/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/incident-labs/[slug]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: incidentStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Bài nằm ở API và chỉ chủ site mở được (proxy đã chặn người khác), slug chỉ biết lúc mở: dựng khi có request, như
// /review-pr/[slug]. Alert, telemetry, code và kết quả đi qua API bằng phiên của người xem.
export const instant = false;

export default async function IncidentLabPage({ params }: PageProps<"/[lang]/incident-labs/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  return <LabConsole slug={slug} locale={lang} />;
}
