import type { Locale } from "@/lib/i18n";

// Dạng câu hỏi gửi xuống trình duyệt (không có đáp án) cho Ôn lại và Phỏng vấn thử.
export type QuestionLevel = "junior" | "mid" | "senior";
// access: free (đáp án trong JSON chủ đề, ai cũng tải được) | pro (đáp án tải từng câu, chỉ Pro).
// max: câu chỉ có ở Pro Max (access "pro" vẫn đúng: câu cần trả phí); đáp án đi qua cùng cổng ở proxy.ts.
// set: bộ câu (chủ đề con) trong topic, để tìm câu cùng ý. extended: câu mở rộng (server/catalog.ts); practice-deck.ts lọc theo cờ này.
export type QuestionCard = { id: string; title: string; level: QuestionLevel; access: "free" | "pro"; max?: true; topic: string; set?: string; extended?: true; href: string };
// Một mục của ô lọc chủ đề ở Ôn lại / Phỏng vấn thử: một nhóm (groups.ts), `topics` là các chủ đề con của nó.
// Số câu hỏi hiện trên site: MỘT cách đếm cho mọi chỗ (đầu trang Phỏng vấn, hero và mô tả trang chủ, khung app, hồ sơ, Giới thiệu),
// từ cùng bộ câu đã lọc ẩn (getQuestionDeck), để không chỗ nào lệch số. Câu trùng id chỉ tính một lần.
export function questionTotal(deck: readonly Pick<QuestionCard, "id">[]) {
  return new Set(deck.map((card) => card.id)).size;
}
export type TopicOption = { id: string; label: string; topics: string[] };

export function matchesArea(options: TopicOption[], area: string, topic: string) {
  return area === "all" || Boolean(options.find((option) => option.id === area)?.topics.includes(topic));
}
// quiz: câu trắc nghiệm của câu (server/parse.ts), chỉ có ở JSON đáp án; trang câu hỏi không dùng.
export type Quiz = { question: string; options: string[]; answer: number; why: string; wrong?: string[] };
// Vì sao một lựa chọn sai là sai (dòng tương ứng trong `wrong`); câu chưa có thì undefined.
export function wrongReason(quiz: Quiz, option: number) {
  return option === quiz.answer ? undefined : quiz.wrong?.[option < quiz.answer ? option : option - 1];
}
// Lời giải thích của một lựa chọn bất kỳ, khi đã được lộ đáp án: đáp án đúng vì sao đúng, lựa chọn sai vì sao sai.
export function optionReason(quiz: Quiz, option: number) {
  return option === quiz.answer ? quiz.why : (wrongReason(quiz, option) ?? "");
}
// Thứ tự hiện 4 lựa chọn: xáo cố định theo id câu (server và trình duyệt ra cùng thứ tự, tải lại không đổi chỗ).
export function optionOrder(id: string) {
  const score = (index: number) => {
    let hash = 2166136261;
    for (const char of `${id}#${index}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
  };
  return [0, 1, 2, 3].sort((a, b) => score(a) - score(b));
}

export type Answer = { short: string; details: string; tips: string; quiz?: Quiz };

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

// Câu trắc nghiệm của các câu free một chủ đề (JSON công khai /search/quizzes/<chủ đề>/, kể cả khách), nhớ trong trang.
const quizCache = new Map<string, Promise<Record<string, Quiz>>>();

export function loadQuizzes(locale: Locale, topic: string) {
  const key = `${locale}/${topic}`;
  let pending = quizCache.get(key);
  if (!pending) {
    pending = fetch(`${locale === "en" ? "/en" : ""}/search/quizzes/${topic}/`)
      .then((response) => (response.ok ? (response.json() as Promise<Record<string, Quiz>>) : {}))
      .catch(() => ({}));
    pending.then((quizzes) => {
      if (!Object.keys(quizzes).length) quizCache.delete(key);
    });
    quizCache.set(key, pending);
  }
  return pending;
}

// Đáp án một câu pro: tải riêng từng câu (proxy.ts chỉ cho Pro, mỗi câu mới trong ngày tính vào hạn mức).
// "locked": chưa có Pro (403 pro_required); "max": câu chỉ có ở Pro Max mà chưa đọc được (403 max_required);
// "limit": hết lượt hôm nay (429 daily_limit).
export type ProAnswerResult = Answer | "locked" | "max" | "limit" | null;
const proAnswerCache = new Map<string, Promise<ProAnswerResult>>();

// inMock: đáp án lật trong buổi Phỏng vấn thử (thành viên chưa Pro dùng lượt thử của buổi đó, không tốn lượt mở câu).
export function loadProAnswer(locale: Locale, card: QuestionCard, inMock = false): Promise<ProAnswerResult> {
  const slug = card.href.split("/").filter(Boolean).pop() ?? "";
  const key = `${locale}/${card.topic}/${slug}${inMock ? "?mock" : ""}`;
  let pending = proAnswerCache.get(key);
  if (!pending) {
    pending = fetch(`${locale === "en" ? "/en" : ""}/interview/answers/${card.topic}/${slug}/${inMock ? "?mock=1" : ""}`, { credentials: "same-origin" })
      .then(async (response): Promise<ProAnswerResult> => {
        if (response.ok) return (await response.json()) as Answer;
        if (response.status === 403) return ((await response.json().catch(() => null)) as { error?: string } | null)?.error === "max_required" ? "max" : "locked";
        if (response.status === 429) return "limit";
        return null;
      })
      .catch(() => null);
    pending.then((result) => {
      if (result === null || result === "limit") proAnswerCache.delete(key);
    });
    proAnswerCache.set(key, pending);
  }
  return pending;
}

// Câu khác cùng bộ với câu vừa làm sai (góp ý trên Threads, 25/12/2026): đổi tình huống để biết mình hiểu hay chỉ thuộc đáp án.
// Ưu tiên câu cùng cấp độ, chưa làm; đã làm hết bộ thì thôi.
export function sameIdeaCard(cards: readonly QuestionCard[], card: QuestionCard, done: Record<string, unknown>) {
  const open = card.set ? cards.filter((item) => item.id !== card.id && item.topic === card.topic && item.set === card.set && !done[item.id]) : [];
  return open.find((item) => item.level === card.level) ?? open[0];
}
