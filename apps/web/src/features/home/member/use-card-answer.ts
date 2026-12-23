import { useEffect, useState } from "react";
import { loadAnswers, loadProAnswer, type ProAnswerResult, type QuestionCard } from "@/features/interview/deck";
import type { Locale } from "@/lib/i18n";

// Đáp án của một thẻ, chỉ tải khi thẻ được lật và giữ lại tới khi thẻ rời chồng. undefined = đang tải.
export function useCardAnswer(locale: Locale, card: QuestionCard, isWanted: boolean) {
  const [answer, setAnswer] = useState<ProAnswerResult | undefined>(undefined);
  useEffect(() => {
    if (!isWanted || answer !== undefined) return;
    let isCancelled = false;
    const pending = card.access === "free" ? loadAnswers(locale, card.topic).then((map) => map[card.id] ?? null) : loadProAnswer(locale, card);
    void pending.then((result) => !isCancelled && setAnswer(result));
    return () => {
      isCancelled = true;
    };
  }, [locale, card, isWanted, answer]);
  return answer;
}
