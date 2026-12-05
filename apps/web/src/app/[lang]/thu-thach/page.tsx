import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { challengePath } from "@/features/challenge/challenge";
import { challengeMetadata, ChallengeRoute } from "@/features/challenge/challenge-route";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/thu-thach">): Promise<Metadata> {
  const { lang } = await params;
  return lang === "vi" ? challengeMetadata("vi") : {};
}

// Thử thách hôm nay, bản tiếng Việt (/thu-thach/). Bản tiếng Anh ở /en/challenge/.
export default async function ChallengeViPage({ params }: PageProps<"/[lang]/thu-thach">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (lang !== "vi") redirect(challengePath(lang));
  return <ChallengeRoute locale="vi" />;
}
