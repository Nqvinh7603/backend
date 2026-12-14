import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { NotebookIndex } from "@/features/notebook/index-view";
import { notebookStrings } from "@/features/notebook/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/notebooks">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang)
    ? {
        title: notebookStrings(lang).title,
        robots: { index: false, follow: false },
      }
    : {};
}

// Sổ tay (features/notebook): chưa ra mắt, proxy 404 cho mọi người trừ chủ site (features/notebook/gate.ts). Trang tĩnh.
export default async function NotebookIndexPage({ params }: PageProps<"/[lang]/notebooks">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="max-w-[80rem]">
      <NotebookIndex locale={lang} />
    </PageBody>
  );
}
