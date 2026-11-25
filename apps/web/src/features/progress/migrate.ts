import { pickCard, pickSaved } from "./merge";
import { LEGACY_QUESTION_PREFIX, questionCardId } from "./question-ids";
import type { CardSchedule, InterviewScore, SavedMark, Store } from "./schema";

// Chuyển tiến độ của câu hỏi cũ (rút từ bài, khoá "interview-<slug tiêu đề>") sang bộ câu hỏi riêng ("kb-<slug>").
// Bảng chuyển: features/progress/legacy-question-map.json (id cũ vi + en → slug mới, hoặc null nếu câu bị bỏ).
// Luật (hàm thuần, chạy lúc đọc, chạy lại bao nhiêu lần cũng ra cùng kết quả):
//   cards      khoá cũ → khoá mới; nhiều câu cũ gộp vào một câu mới, hoặc câu mới đã có lịch: lần trả lời sau cùng thắng
//              (`at` lớn hơn; bên không có `at` là dữ liệu bản rất cũ nên thua; không bên nào có thì như pickCard).
//   interview  điểm của lần chấm sau cùng.
//   saved      "question:<id cũ>" → "question:kb-<slug>", lần bấm sau cùng thắng (giữ tombstone như merge).
//   khoá cũ    luôn bị xoá sau khi chuyển; câu bị bỏ (null) hoặc không có trong bảng thì bỏ luôn tiến độ của câu đó.
// Máy chưa cập nhật đẩy lên khoá cũ thì lần gộp sau mang chúng về lại, và lần đọc tiếp theo chuyển tiếp: không mất, không đếm đôi.
export type LegacyQuestionMap = Record<string, string | null>;

const SAVED_LEGACY = `question:${LEGACY_QUESTION_PREFIX}`;

export function hasLegacyQuestions(store: Store) {
  const isLegacy = (key: string) => key.startsWith(LEGACY_QUESTION_PREFIX);
  return Object.keys(store.cards ?? {}).some(isLegacy) || Object.keys(store.interview ?? {}).some(isLegacy) || Object.keys(store.saved ?? {}).some((key) => key.startsWith(SAVED_LEGACY));
}

export function latestCard(a: CardSchedule, b: CardSchedule): CardSchedule {
  if (a.at !== undefined && b.at !== undefined) return a.at === b.at ? pickCard(a, b) : b.at > a.at ? b : a;
  if (a.at !== undefined) return a;
  if (b.at !== undefined) return b;
  return pickCard(a, b);
}

const latestScore = (a: InterviewScore, b: InterviewScore) => (b.at > a.at ? b : a.at > b.at ? a : b.score > a.score ? b : a);

function moveKeys<T>(map: Record<string, T> | undefined, prefix: string, rename: (legacyId: string) => string | null, pick: (a: T, b: T) => T): Record<string, T> | undefined {
  if (!map || !Object.keys(map).some((key) => key.startsWith(prefix))) return map;
  const out: Record<string, T> = {};
  const moved: [string, T][] = [];
  for (const [key, value] of Object.entries(map)) {
    if (!key.startsWith(prefix)) out[key] = value;
    else {
      const target = rename(key.slice(prefix.length - LEGACY_QUESTION_PREFIX.length));
      if (target) moved.push([target, value]);
    }
  }
  // Khoá cũ đổ vào sau, so với giá trị đang có ở khoá mới; thứ tự không quan trọng vì pick giao hoán.
  for (const [target, value] of moved) out[target] = target in out ? pick(out[target], value) : value;
  return out;
}

export function migrateLegacyQuestions(store: Store, map: LegacyQuestionMap): Store {
  if (!hasLegacyQuestions(store)) return store;
  const target = (legacyId: string) => {
    const slug = map[legacyId];
    return slug ? questionCardId(slug) : null;
  };
  const next: Store = { ...store };
  const cards = moveKeys(store.cards, LEGACY_QUESTION_PREFIX, target, latestCard);
  const interview = moveKeys(store.interview, LEGACY_QUESTION_PREFIX, target, latestScore);
  const saved = moveKeys<SavedMark>(store.saved, SAVED_LEGACY, (legacyId) => {
    const id = target(legacyId);
    return id ? `question:${id}` : null;
  }, pickSaved);
  if (cards) next.cards = cards;
  if (interview) next.interview = interview;
  if (saved) next.saved = saved;
  return next;
}
