import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { LeaderboardScreen } from "@/features/level-test/leaderboard-screen";
import { levelTestStrings } from "@/features/level-test/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test/leaderboard">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: levelTestStrings(lang).boardTitle, robots: { index: false, follow: false } } : {};
}

// Bảng xếp hạng tuần của Kiểm tra trình độ (thành viên; dữ liệu từ API khi đã đăng nhập).
export default async function LevelTestLeaderboardPage({ params }: PageProps<"/[lang]/level-test/leaderboard">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = levelTestStrings(lang);
  return (
    <PageBody className="max-w-[56rem]">
      <PageHeader title={t.boardTitle} lead={t.boardLead} />
      <LeaderboardScreen locale={lang} />
    </PageBody>
  );
}
