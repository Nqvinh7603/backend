import type { Answer } from "./document";
import { techRank } from "./techs";

// "Câu sẽ bị hỏi" (tab thứ hai của một hồ sơ): câu phỏng vấn khớp stack, nhóm theo công nghệ, nhóm "Kể về dự án" đứng
// đầu. Ánh xạ dựng sẵn lúc build (scripts/build-project-questions.mjs → questions.generated.json, ~100 KB, tải lười).
// Gói miễn phí thấy 3 câu đầu mỗi công nghệ, phần còn lại là một dòng khoá mời Pro; nhóm "Kể về dự án" không khoá.
// Cổng này chỉ giấu tên câu ở trình duyệt: đáp án câu Pro vẫn do proxy chặn như mọi nơi khác.

export type QuestionLevel = "junior" | "mid" | "senior";
type Row = [vi: string, en: string, level: "j" | "m" | "s", access: "f" | "p"];
export type QuestionMap = { q: Record<string, Row>; tech: Record<string, string[]>; story: string[] };

export type QuestionItem = { key: string; topic: string; slug: string; title: string; level: QuestionLevel; isPro: boolean };
export type QuestionGroup = {
  id: string; // "story" hoặc mã công nghệ
  items: QuestionItem[]; // mọi câu của nhóm (đã lọc theo gói ở `visible`)
  visible: QuestionItem[]; // câu người dùng được thấy
  locked: number; // số câu bị khoá (gói miễn phí)
  ok: number; // số câu đã đánh dấu "Trả lời được" trong nhóm
};

export const FREE_PER_TECH = 3;
export const STORY_GROUP = "story";

const LEVELS = { j: "junior", m: "mid", s: "senior" } as const;

let pending: Promise<QuestionMap> | null = null;

export function loadQuestionMap(): Promise<QuestionMap> {
  pending ??= import("./questions.generated.json").then((module) => module.default as unknown as QuestionMap);
  return pending;
}

export function questionItem(map: QuestionMap, key: string, locale: "vi" | "en"): QuestionItem | undefined {
  const row = map.q[key];
  if (!row) return undefined;
  const [topic, slug] = key.split("/");
  return { key, topic, slug, title: locale === "en" ? row[1] : row[0], level: LEVELS[row[2]], isPro: row[3] === "p" };
}

// Mọi câu khớp stack (kể cả nhóm Kể về dự án và câu bị khoá): mẫu số của "x/y trả lời được".
export function matchedKeys(map: QuestionMap, stack: string[]): Set<string> {
  const keys = new Set(map.story);
  for (const id of stack) for (const key of map.tech[id] ?? []) keys.add(key);
  return keys;
}

// Đếm câu trả lời trong phạm vi stack hiện tại (đánh dấu của công nghệ đã bỏ khỏi stack không tính).
export function answerCounts(map: QuestionMap, stack: string[], answers: Record<string, Answer>) {
  const keys = matchedKeys(map, stack);
  let ok = 0;
  let no = 0;
  for (const [key, answer] of Object.entries(answers)) {
    if (!keys.has(key)) continue;
    if (answer === "ok") ok += 1;
    else no += 1;
  }
  return { total: keys.size, ok, no, unmarked: keys.size - ok - no };
}

export function buildGroups(map: QuestionMap, stack: string[], answers: Record<string, Answer>, options: { isPro: boolean; locale: "vi" | "en" }): QuestionGroup[] {
  const group = (id: string, keys: string[], gated: boolean): QuestionGroup => {
    const items = keys.map((key) => questionItem(map, key, options.locale)).filter((item): item is QuestionItem => Boolean(item));
    const visible = gated && !options.isPro ? items.slice(0, FREE_PER_TECH) : items;
    return { id, items, visible, locked: items.length - visible.length, ok: items.filter((item) => answers[item.key] === "ok").length };
  };
  const techs = [...new Set(stack)]
    .filter((id) => (map.tech[id]?.length ?? 0) > 0)
    .sort((a, b) => techRank(a) - techRank(b))
    .map((id) => group(id, map.tech[id], true));
  return [group(STORY_GROUP, map.story, false), ...techs];
}

// Câu "Chưa" có thể đưa vào Ôn lại: chỉ câu người dùng đang thấy trong phạm vi stack.
export function notYetKeys(groups: QuestionGroup[], answers: Record<string, Answer>) {
  const keys = new Set<string>();
  for (const group of groups) for (const item of group.visible) if (answers[item.key] === "no") keys.add(item.key);
  return [...keys];
}
