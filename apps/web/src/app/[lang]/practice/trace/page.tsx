import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { traceStrings } from "@/features/trace/strings";
import { TraceStudio } from "@/features/trace/trace-studio";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/practice/trace">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = traceStrings(lang);
  return pageMetadata({ locale: lang, path: "/practice/trace/", title: text.metaTitle, description: text.metaDescription, siteName: getStrings(lang).siteTitle });
}

// "Chạy từng dòng" cho code của người học: trang tĩnh, công khai. Ví dụ có sẵn chạy ngay trong trình duyệt từ dấu vết ghi trước;
// chạy code tự viết gọi /api/trace (cần đăng nhập).
export default async function TracePage({ params }: PageProps<"/[lang]/practice/trace">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <TraceStudio locale={lang} />;
}
