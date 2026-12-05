import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { BoardsHome } from "@/features/boards/boards-home";
import { boardStrings } from "@/features/boards/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/boards">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: boardStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Bảng kanban riêng của từng thành viên; dữ liệu tải ở trình duyệt.
export default async function BoardsPage({ params }: PageProps<"/[lang]/me/boards">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = boardStrings(lang);
  return (
    <PageBody>
      <PageHeader title={t.title} lead={t.lead} className="mb-8" />
      <BoardsHome locale={lang} />
    </PageBody>
  );
}
