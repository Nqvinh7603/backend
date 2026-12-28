// Dữ liệu tiến độ: cùng khoá localStorage và cùng dạng với site Astro cũ (src/scripts/progress.ts ở gốc repo),
// để người đã học ở bản cũ không mất gì. Chỉ được THÊM trường tuỳ chọn; site cũ ghi lại cả object nên trường lạ vẫn còn.
export const STORAGE_KEY = "vinhnq-progress";

export type Status = "todo" | "doing" | "done";
export type Plan = { perDay: number; scope: "core" | "all" };
export type Reading = { percent: number; at: number };
// Lịch Leitner của một thẻ. `at` (lúc trả lời) là trường mới, bản cũ không có; dùng để gộp hai máy cho đúng.
export type CardSchedule = { box: number; due: number; at?: number };
// Hoạt động một ngày (giờ máy người học). `code` chỉ còn để đọc dữ liệu cũ. `interviews` là trường mới (phỏng vấn thử).
// `done` là các thẻ "loại:khoá" đã tính trong ngày, để mỗi thứ chỉ tính một lần.
export type DayLog = { cards: number; topics: number; code: number; interviews?: number; done?: string[] };
// Điểm tự chấm 1–5 của câu phỏng vấn thử gần nhất.
export type InterviewScore = { score: number; at: number };
// Một mục "Đã lưu" (bài hay câu hỏi), khoá "post:<slug>" / "question:<id>". `at` là lần bấm sau cùng; `off` = đã bỏ lưu.
// Bỏ lưu vẫn giữ mục (tombstone) để khi gộp hai máy, lần bỏ lưu không bị bên còn giữ bản cũ hồi sinh.
export type SavedMark = { at: number; off?: true };
// Code đang viết của một bài tập chạy được (khoá = slug bài tập), `at` là lần sửa sau cùng. Bài đã nộp đúng nằm ở `solved`.
export type CodeDraft = { source: string; at: number };
// Mô phỏng đã chạy tới bước nào (khoá = id luồng): `step` là bước xa nhất đã xem (đếm từ 1), `at` là lúc đi tới bước đó.
export type SimProgress = { step: number; at: number };
// Vườn linh thú (features/pet), chỉ có khi người học đã mở trang vườn. got: đồ ăn hái được mỗi ngày; fed: lượt cho ăn, khoá
// "ngày:con"; pick: con đang nuôi. Đồ ăn còn lại và cấp đều tính từ hai bộ đếm này (features/pet/garden.ts), không lưu riêng.
export type Garden = { got: Record<string, number>; fed: Record<string, number>; pick?: { id: string; at: number } };

export type Store = {
  version: 1;
  nodes: Record<string, Status>;
  reading: Record<string, Reading>;
  cards?: Record<string, CardSchedule>;
  days?: Record<string, DayLog>;
  learned?: Record<string, number>;
  plan?: Plan;
  // Lúc đổi kế hoạch (mới), để gộp hai máy giữ kế hoạch đổi sau cùng.
  planAt?: number;
  labs?: Record<string, number[]>;
  // Bài tập code đã nộp đúng: slug → lúc nộp (ms).
  solved?: Record<string, number>;
  code?: Record<string, CodeDraft>;
  interview?: Record<string, InterviewScore>;
  saved?: Record<string, SavedMark>;
  sims?: Record<string, SimProgress>;
  garden?: Garden;
  // Bài học "Học từ số 0" (features/learn) đã học xong: slug → lúc xong (ms).
  lessons?: Record<string, number>;
};

export function emptyStore(): Store {
  return { version: 1, nodes: {}, reading: {} };
}

export function isStore(value: unknown): value is Store {
  const store = value as Store;
  return typeof store === "object" && store !== null && store.version === 1 && typeof store.nodes === "object" && store.nodes !== null && typeof store.reading === "object" && store.reading !== null;
}

export function emptyDay(): DayLog {
  return { cards: 0, topics: 0, code: 0 };
}

export function isEmptyStore(store: Store) {
  const sizes = [store.nodes, store.reading, store.cards, store.days, store.learned, store.labs, store.solved, store.interview, store.saved, store.code, store.sims, store.lessons].map((map) => Object.keys(map ?? {}).length);
  return sizes.every((size) => size === 0) && !store.plan && !store.garden;
}
