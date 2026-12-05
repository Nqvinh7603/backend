import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BoardView } from "@/features/boards/board-view";
import { boardStrings } from "@/features/boards/strings";
import { isLocale } from "@/lib/i18n";

// Không dựng sẵn bảng nào lúc build (bảng là riêng tư, tải ở trình duyệt): Cache Components cần ít nhất một tham số,
// nên dựng một id không hợp lệ (luôn 404), như hồ sơ công khai /u/[username].
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ id: "0" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/me/boards/[id]">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: boardStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Một bảng: toàn bộ khung dưới header (data-board, xem globals.css). Bảng là riêng tư nên tải ở trình duyệt bằng phiên của người xem.
export default async function BoardPage({ params }: PageProps<"/[lang]/me/boards/[id]">) {
  const { lang, id } = await params;
  const boardId = Number(id);
  if (!isLocale(lang) || !Number.isSafeInteger(boardId) || boardId <= 0) notFound();
  return (
    <Suspense>
      <BoardView boardId={boardId} locale={lang} />
    </Suspense>
  );
}
