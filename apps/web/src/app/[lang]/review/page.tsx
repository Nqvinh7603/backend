import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewScreen } from "@/features/review/review-screen";
import { areaOptions } from "@/features/review/server/areas";
import { getReviewDeck } from "@/features/review/server/cards";
import { reviewStrings } from "@/features/review/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/review">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: reviewStrings(lang).title } : {};
}

export default async function ReviewPage({ params }: PageProps<"/[lang]/review">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const deck = await getReviewDeck(lang);
  return <ReviewScreen locale={lang} deck={deck} areas={areaOptions(lang, deck.cards)} />;
}
