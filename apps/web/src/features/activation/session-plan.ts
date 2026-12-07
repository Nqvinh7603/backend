import type { QuestionCard, QuestionLevel } from "@/features/interview/deck";

// Buổi học đầu sau đăng ký (07/12/2026; 60/74 thành viên chưa lưu tiến độ nào): 3 thẻ chốt của câu MIỄN PHÍ đúng level
// người mới chọn ở /welcome/ (chưa chọn thì Junior), rồi 1 câu trắc nghiệm, rồi màn "Bạn vừa học 3 câu, mai ôn tiếp".
// Phần thuần: chọn thẻ, đổi level của bước chào mừng sang level câu hỏi, các bước của buổi.

export const SESSION_SIZE = 3;

export type SessionStep = { kind: "card"; index: number } | { kind: "quiz" } | { kind: "done" };

// Bước chào mừng lưu junior | middle | senior; câu hỏi dùng junior | mid | senior. Lạ hoặc chưa chọn: Junior.
export function sessionLevel(welcomeLevel: string | null | undefined): QuestionLevel {
  return welcomeLevel === "middle" ? "mid" : welcomeLevel === "senior" ? "senior" : "junior";
}

// 3 câu free của level, mỗi câu một chủ đề khác nhau nếu được (theo thứ tự của bộ câu: chủ đề nền trước); thiếu thì lấy
// thêm câu free cùng level cùng chủ đề, rồi câu free Junior.
export function pickSessionCards(deck: QuestionCard[], level: QuestionLevel, size = SESSION_SIZE): QuestionCard[] {
  const free = deck.filter((card) => card.access === "free");
  const picked: QuestionCard[] = [];
  const add = (card: QuestionCard) => picked.length < size && !picked.some((item) => item.id === card.id) && picked.push(card);
  const ofLevel = free.filter((card) => card.level === level);
  const topics = new Set<string>();
  for (const card of ofLevel) {
    if (topics.has(card.topic)) continue;
    topics.add(card.topic);
    add(card);
  }
  ofLevel.forEach(add);
  free.filter((card) => card.level === "junior").forEach(add);
  return picked;
}

// Bước kế tiếp: hết thẻ thì sang trắc nghiệm (nếu có câu trắc nghiệm), rồi xong.
export function nextStep(step: SessionStep, cardCount: number, hasQuiz: boolean): SessionStep {
  if (step.kind === "card") {
    if (step.index + 1 < cardCount) return { kind: "card", index: step.index + 1 };
    return hasQuiz ? { kind: "quiz" } : { kind: "done" };
  }
  return { kind: "done" };
}

// Vị trí trên thanh tiến độ (1-based) và tổng số bước của buổi.
export function stepPosition(step: SessionStep, cardCount: number, hasQuiz: boolean) {
  const total = cardCount + (hasQuiz ? 1 : 0);
  const current = step.kind === "card" ? step.index + 1 : total;
  return { current, total };
}
