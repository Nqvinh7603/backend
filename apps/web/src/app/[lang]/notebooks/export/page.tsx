import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotebookExport } from "@/features/notebook/export-view";
import { isLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Notebook export",
  robots: { index: false, follow: false },
};

// Công cụ xuất ảnh của chủ site (scripts/export-notebook.mjs): cùng cổng /notebooks ở proxy, bản đầy đủ của mọi trang.
export default async function NotebookExportPage({ params }: PageProps<"/[lang]/notebooks/export">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <NotebookExport locale={lang} />;
}
