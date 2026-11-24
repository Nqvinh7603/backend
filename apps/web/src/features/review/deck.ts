import type { Locale } from "@/lib/i18n";

// Dạng thẻ dùng chung cho Ôn thẻ và Phỏng vấn thử (server dựng ở server/cards.ts, trình duyệt chỉ nhận phần nhẹ).
export const CARD_KINDS = ["tradeoff", "pitfall", "interview", "til"] as const;
export type CardKind = (typeof CARD_KINDS)[number];
export type CardLevel = "junior" | "mid" | "senior";
export type DeckCard = { id: string; kind: CardKind; level?: CardLevel; area?: string; title: string; slug: string };
export type ReviewDeck = { cards: DeckCard[]; postTitles: Record<string, string> };
export type AreaOption = { id: string; label: string };

export function postHref(locale: Locale, card: DeckCard) {
  return `${locale === "en" ? "/en" : ""}/posts/${card.slug}/#${card.id}`;
}

// Đáp án tải theo bài (một JSON tĩnh mỗi bài), nhớ lại trong trang để lật thẻ kế tiếp không phải chờ.
const answerCache = new Map<string, Promise<Record<string, string>>>();

export function loadAnswers(locale: Locale, slug: string) {
  const key = `${locale}/${slug}`;
  let pending = answerCache.get(key);
  if (!pending) {
    pending = fetch(`${locale === "en" ? "/en" : ""}/review/answers/${slug}/`)
      .then((response) => (response.ok ? (response.json() as Promise<Record<string, string>>) : {}))
      .catch(() => ({}));
    pending.then((answers) => {
      if (!Object.keys(answers).length) answerCache.delete(key);
    });
    answerCache.set(key, pending);
  }
  return pending;
}
