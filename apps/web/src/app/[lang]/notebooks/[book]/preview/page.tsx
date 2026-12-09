import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { BookView } from "@/features/notebook/book-view";
import { getNotebook, isWritten, NOTEBOOKS } from "@/features/notebook/catalog";
import { isLocale } from "@/lib/i18n";

export function generateStaticParams() {
  return NOTEBOOKS.filter((notebook) => notebook.pages.some(isWritten)).map((notebook) => ({ book: notebook.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/notebooks/[book]/preview">): Promise<Metadata> {
  const { lang, book } = await params;
  const notebook = isLocale(lang) ? getNotebook(lang, book, { preview: true }) : undefined;
  return notebook
    ? {
        title: notebook.title,
        description: notebook.summary,
        robots: { index: false, follow: false },
      }
    : {};
}

// Bản xem trước (người chưa mua): dữ liệu đã cắt trên server (catalog.ts, localNotebook preview), chỉ có 3 khối đầu của trang
// viết đầu tiên và tiêu đề các khối khoá. Proxy viết lại ngầm vào đây; chủ site mở thẳng để soát.
export default async function NotebookPreviewPage({ params }: PageProps<"/[lang]/notebooks/[book]/preview">) {
  const { lang, book } = await params;
  if (!isLocale(lang)) notFound();
  const notebook = getNotebook(lang, book, { preview: true });
  if (!notebook || !notebook.pages.some((page) => !page.soon)) notFound();
  return (
    <PageBody className="mx-0 max-w-[76rem]">
      <BookView notebook={notebook} />
    </PageBody>
  );
}
