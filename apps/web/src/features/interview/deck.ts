import type { Locale } from "@/lib/i18n";

// Dạng câu hỏi gửi xuống trình duyệt (không có đáp án) cho Ôn lại và Phỏng vấn thử.
export type QuestionLevel = "junior" | "mid" | "senior";
export type QuestionCard = { id: string; title: string; level: QuestionLevel; topic: string; href: string };
export type TopicOption = { id: string; label: string };
export type Answer = { short: string; details: string; tips: string };

// "Đã học" = câu đã có lịch Leitner (đánh dấu đã học hoặc đã ôn ít nhất một lần).
export function isLearned(cards: Record<string, unknown> | undefined, id: string) {
  return Boolean(cards?.[id]);
}

// Đáp án tải theo chủ đề (một JSON tĩnh mỗi chủ đề), nhớ lại trong trang để sang câu kế tiếp không phải chờ.
const answerCache = new Map<string, Promise<Record<string, Answer>>>();

export function loadAnswers(locale: Locale, topic: string) {
  const key = `${locale}/${topic}`;
  let pending = answerCache.get(key);
  if (!pending) {
    pending = fetch(`${locale === "en" ? "/en" : ""}/interview/answers/${topic}/`)
      .then((response) => (response.ok ? (response.json() as Promise<Record<string, Answer>>) : {}))
      .catch(() => ({}));
    pending.then((answers) => {
      if (!Object.keys(answers).length) answerCache.delete(key);
    });
    answerCache.set(key, pending);
  }
  return pending;
}
