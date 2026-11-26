import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { Leaderboard } from "@/features/profile/leaderboard";
import { profileStrings } from "@/features/profile/strings";
import { isLocale } from "@/lib/i18n";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/leaderboard">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = profileStrings(lang).board;
  return { title: text.title, description: text.lead, alternates: pageAlternates(lang, "/leaderboard/") };
}

// Bảng xếp hạng: trang tĩnh, bảng tải phía trình duyệt từ /api/leaderboard (API tính sẵn bằng job 15 phút một lần).
export default async function LeaderboardPage({ params }: PageProps<"/[lang]/leaderboard">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = profileStrings(lang).board;
  return (
    <PageBody className="max-w-[52rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <Leaderboard locale={lang} />
    </PageBody>
  );
}
