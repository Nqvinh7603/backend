import type { QuestionCard, QuestionLevel, TopicOption } from "./deck";

// Lướt nhanh, Trắc nghiệm và Phỏng vấn thử ưu tiên câu hay hỏi (26/12/2026): câu mở rộng chỉ vào khi người dùng chọn đúng
// chủ đề mở rộng. Ôn lại không dùng file này: thẻ đã học luôn phải hiện, kể cả câu mở rộng.

// extended: lựa chọn chỉ gồm câu mở rộng của một chủ đề.
export type PracticeArea = TopicOption & { extended?: true };

type AreaGroup = { id: string; title: string; coreCount: number; topics: { id: string; title: string; questionCount: number; coreCount: number }[] };

// Ô lọc chủ đề: các nhóm như cũ, rồi mỗi chủ đề có câu mở rộng một lựa chọn riêng. Nhóm toàn câu mở rộng (Tester & QA)
// đã tự là chủ đề mở rộng nên không lặp lại ở dưới.
export function practiceAreas(groups: readonly AreaGroup[], extendedLabel: string): PracticeArea[] {
  return [
    ...groups.map((group) => ({ id: group.id, label: group.title, topics: group.topics.map((topic) => topic.id) })),
    ...groups
      .filter((group) => group.coreCount > 0)
      .flatMap((group) => group.topics)
      .filter((topic) => topic.questionCount > topic.coreCount)
      .map((topic) => ({ id: `extended:${topic.id}`, label: `${extendedLabel}: ${topic.title}`, topics: [topic.id], extended: true as const })),
  ];
}

export function practiceCards(cards: readonly QuestionCard[], areas: readonly PracticeArea[], area: string, level: "all" | QuestionLevel): QuestionCard[] {
  const option = areas.find((item) => item.id === area);
  const inArea = area === "all" ? cards : cards.filter((card) => option?.topics.includes(card.topic));
  const core = inArea.filter((card) => !card.extended);
  // Xét "nhóm toàn câu mở rộng" trước khi lọc cấp độ: một cấp hết câu hay hỏi thì để trống, không lẳng lặng thay bằng câu mở rộng.
  const pool = option?.extended ? inArea.filter((card) => card.extended) : core.length > 0 || area === "all" ? core : inArea;
  return pool.filter((card) => level === "all" || card.level === level);
}

// Khoá lưu vị trí trên máy. Trước 26/12/2026 khoá là "<chủ đề>:<cấp>" và vị trí đếm trên toàn bộ kho câu.
export const practiceKey = (area: string, level: string) => `core:${area}:${level}`;
export const oldPracticeKey = (area: string, level: string) => `${area}:${level}`;

// Vị trí trong bộ câu cũ đổi sang bộ mới: số câu của bộ mới đứng trước vị trí đó.
export function carryIndex(oldDeck: readonly QuestionCard[], deck: readonly QuestionCard[], index: number) {
  const kept = new Set(deck.map((card) => card.id));
  return oldDeck.slice(0, index).filter((card) => kept.has(card.id)).length;
}
