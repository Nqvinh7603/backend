import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { Leaderboard, LeaderboardFallback } from "@/features/profile/leaderboard";
import { profileStrings } from "@/features/profile/strings";
import { isLocale } from "@/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/leaderboard">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = profileStrings(lang).board;
  // noindex, follow: bảng đổi 15 phút một lần và dựng phía trình duyệt (HTML tĩnh không có dòng nào), nội dung mỏng cho
  // máy tìm kiếm. Hồ sơ công khai tự lập chỉ mục được ở /u/<tên>.
  return { title: text.title, description: text.lead, alternates: pageAlternates(lang, "/leaderboard/"), robots: { index: false, follow: true } };
}

// Bảng xếp hạng: trang tĩnh, bảng tải phía trình duyệt từ /api/leaderboard (API tính sẵn bằng job 15 phút một lần).
export default async function LeaderboardPage({ params }: PageProps<"/[lang]/leaderboard">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = profileStrings(lang).board;
  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <Suspense fallback={<LeaderboardFallback />}>
        <Leaderboard locale={lang} />
      </Suspense>
    </PageBody>
  );
}
