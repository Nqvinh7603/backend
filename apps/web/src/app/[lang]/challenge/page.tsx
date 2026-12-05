import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { challengePath } from "@/features/challenge/challenge";
import { challengeMetadata, ChallengeRoute } from "@/features/challenge/challenge-route";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/challenge">): Promise<Metadata> {
  const { lang } = await params;
  return lang === "en" ? challengeMetadata("en") : {};
}

// Today's challenge, English (/en/challenge/). The Vietnamese page lives at /thu-thach/.
export default async function ChallengeEnPage({ params }: PageProps<"/[lang]/challenge">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (lang !== "en") redirect(challengePath(lang));
  return <ChallengeRoute locale="en" />;
}
