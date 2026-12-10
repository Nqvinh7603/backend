import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { BookView } from "@/features/notebook/book-view";
import { getNotebook, isWritten, NOTEBOOKS } from "@/features/notebook/catalog";
import { isLocale } from "@/lib/i18n";

// Cuốn chưa có trang nào viết xong thì không có trang riêng (mục lục ghi "Sắp ra").
export function generateStaticParams() {
  return NOTEBOOKS.filter((notebook) => notebook.pages.some(isWritten)).map((notebook) => ({ book: notebook.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/notebooks/[book]">): Promise<Metadata> {
  const { lang, book } = await params;
  const notebook = isLocale(lang) ? getNotebook(lang, book) : undefined;
  return notebook
    ? {
        title: notebook.title,
        description: notebook.summary,
        robots: { index: false, follow: false },
      }
    : {};
}

// Bản đầy đủ của một cuốn. Proxy chỉ trả trang này cho người có quyền đọc cuốn đó (hasNotebook); người khác nhận ngầm
// /notebooks/<id>/preview/ ở cùng URL, nên nội dung khoá không bao giờ tới trình duyệt của họ.
export default async function NotebookBookPage({ params }: PageProps<"/[lang]/notebooks/[book]">) {
  const { lang, book } = await params;
  if (!isLocale(lang)) notFound();
  const notebook = getNotebook(lang, book);
  if (!notebook || !notebook.pages.some((page) => !page.soon)) notFound();
  return (
    <PageBody className="mx-0 max-w-[76rem]">
      <BookView notebook={notebook} />
    </PageBody>
  );
}
