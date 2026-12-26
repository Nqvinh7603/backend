import { matchesArea, type QuestionCard, type QuestionLevel } from "./deck";
import { groupOfTopic } from "./groups";
import { practiceKey, type PracticeArea } from "./practice-deck";

// Chỗ đang học dở của Lướt nhanh và Trắc nghiệm trong localStorage: mỗi màn một khoá, trong đó mỗi bộ lọc một mục.
// Trước 26/12/2026 mục tên "<chủ đề>:<cấp>" và vị trí đếm trên toàn bộ kho câu, gồm cả câu mở rộng; nay là practiceKey, đếm trên
// bộ câu của practice-deck.ts. Mục cũ chỉ đọc để quy đổi. Vị trí đếm trên những câu người đó mở được, nên chỉ quy đổi khi đã biết quyền.
export const QUIZ_STORE = "quiz-progress";
export const SKIM_STORE = "skim-position";

export type Entries = Record<string, unknown>;
export type QuizPick = { ok: boolean; pick: number };
export type QuizSaved = { index: number; results: Record<string, QuizPick> };
type Scope = { questions: readonly QuestionCard[]; areas: PracticeArea[]; area: string; level: "all" | QuestionLevel; canOpen: (card: QuestionCard) => boolean };

const oldKey = (area: string, level: string) => `${area}:${level}`;

export function readEntries(store: string): Entries {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(store) ?? "{}");
    return value && typeof value === "object" ? (value as Entries) : {};
  } catch {
    return {};
  }
}

export function writeEntry(store: string, key: string, value: unknown) {
  try {
    localStorage.setItem(store, JSON.stringify({ ...readEntries(store), [key]: value }));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất chỗ đang học khi tải lại trang.
  }
}

// Lướt nhanh lưu một số, Trắc nghiệm lưu { index, results }.
function entryIndex(entry: unknown): number | undefined {
  const index = entry && typeof entry === "object" ? (entry as { index?: unknown }).index : entry;
  return typeof index === "number" && Number.isInteger(index) && index >= 0 ? index : undefined;
}

function entryResults(entry: unknown): Record<string, QuizPick> {
  const results = entry && typeof entry === "object" ? (entry as { results?: unknown }).results : undefined;
  return results && typeof results === "object" ? (results as Record<string, QuizPick>) : {};
}

// Vị trí trong bộ câu cũ đổi sang bộ mới: số câu của bộ mới đứng trước vị trí đó.
export function carryIndex(oldDeck: readonly { id: string }[], deck: readonly { id: string }[], index: number) {
  const kept = new Set(deck.map((card) => card.id));
  return oldDeck.slice(0, index).filter((card) => kept.has(card.id)).length;
}

// Câu của một mục "Mở rộng: …" trước đây nằm trong nhóm của chủ đề đó và trong Mọi chủ đề.
function oldAreas({ areas, area }: Scope) {
  const option = areas.find((item) => item.id === area);
  return option?.extended ? [groupOfTopic(option.topics[0])?.id ?? "all", "all"] : [area];
}

function carriedIndex(entries: Entries, scope: Scope, deck: readonly QuestionCard[]): number | undefined {
  for (const area of oldAreas(scope)) {
    const index = entryIndex(entries[oldKey(area, scope.level)]);
    if (index === undefined) continue;
    const oldDeck = scope.questions.filter((card) => scope.canOpen(card) && (scope.level === "all" || card.level === scope.level) && matchesArea(scope.areas, area, card.topic));
    return carryIndex(oldDeck, deck, index);
  }
  return undefined;
}

// Kết quả cũ của một bộ lọc. Mục mở rộng là bộ lọc mới nên gom từ mọi bộ lọc cũ; hai nơi khác nhau thì giữ lần sai, để câu đó còn được làm lại.
export function carriedResults(entries: Entries, scope: Pick<Scope, "areas" | "area" | "level">, deck: readonly QuestionCard[]): Record<string, QuizPick> {
  if (!scope.areas.find((item) => item.id === scope.area)?.extended) return entryResults(entries[oldKey(scope.area, scope.level)]);
  const ids = new Set(deck.map((card) => card.id));
  const results: Record<string, QuizPick> = {};
  for (const [key, entry] of Object.entries(entries)) {
    if (key.startsWith("core:")) continue; // mục của practiceKey
    for (const [id, pick] of Object.entries(entryResults(entry))) if (ids.has(id) && results[id]?.ok !== false) results[id] = pick;
  }
  return results;
}

// undefined: chưa từng học bộ lọc này. Chỉ gọi khi đã biết quyền (canOpen đúng với tài khoản).
export function restoreSkim(entries: Entries, scope: Scope, deck: readonly QuestionCard[]): number | undefined {
  return entryIndex(entries[practiceKey(scope.area, scope.level)]) ?? carriedIndex(entries, scope, deck);
}

export function restoreQuiz(entries: Entries, scope: Scope, deck: readonly QuestionCard[]): QuizSaved | undefined {
  const current = entries[practiceKey(scope.area, scope.level)];
  if (current) return { index: entryIndex(current) ?? 0, results: entryResults(current) };
  const index = carriedIndex(entries, scope, deck);
  const results = carriedResults(entries, scope, deck);
  return index === undefined && Object.keys(results).length === 0 ? undefined : { index: index ?? 0, results };
}

// Lúc /api/me chưa về: hiện vị trí đã lưu ở khoá mới (nếu có) và kết quả cũ theo id câu, chưa quy đổi vị trí nào.
export function previewIndex(entries: Entries, area: string, level: string) {
  return entryIndex(entries[practiceKey(area, level)]) ?? 0;
}

export function previewQuiz(entries: Entries, scope: Pick<Scope, "areas" | "area" | "level">, deck: readonly QuestionCard[]): QuizSaved {
  const current = entries[practiceKey(scope.area, scope.level)];
  return { index: previewIndex(entries, scope.area, scope.level), results: current ? entryResults(current) : carriedResults(entries, scope, deck) };
}

// Thao tác trong lúc /api/me chưa về đếm trên bộ câu miễn phí: vị trí đã lưu thắng, câu vừa trả lời thì giữ.
export function settleQuiz(restored: QuizSaved | undefined, early: QuizSaved): QuizSaved {
  return restored ? { index: restored.index, results: { ...restored.results, ...early.results } } : early;
}

type ListedQuestion = { id: string; extended?: true };

// Trang Phỏng vấn cần danh sách câu để quy đổi vị trí cũ của "Mọi chủ đề".
export function needsCarry(entries: Entries) {
  return entries[practiceKey("all", "all")] === undefined && (entryIndex(entries[oldKey("all", "all")]) ?? 0) > 0;
}

// Vị trí đang dở của "Mọi chủ đề" cho mục "tiếp tục" ở đầu trang Phỏng vấn; 0 khi chưa học hoặc đã học hết. openable: câu người này mở được.
export function resumeIndex(entries: Entries, openable: readonly ListedQuestion[]) {
  if (!needsCarry(entries)) return previewIndex(entries, "all", "all");
  const deck = openable.filter((question) => !question.extended);
  const index = carryIndex(openable, deck, entryIndex(entries[oldKey("all", "all")]) ?? 0);
  return index < deck.length ? index : 0;
}
