// Tiến độ học chỉ lưu trong trình duyệt (localStorage). Xuất/nhập file JSON để mang sang máy khác.
export type Status = "todo" | "doing" | "done";
// Kế hoạch học mỗi ngày: số bài mới một ngày và phạm vi (chỉ bài lõi hay tất cả).
export type Plan = { perDay: number; scope: "core" | "all" };
type Reading = { percent: number; at: number };
// Lịch ôn thẻ theo hộp Leitner: nhớ thì lên hộp, giãn lịch gấp đôi; quên thì về hộp 1.
type CardSchedule = { box: number; due: number };
// Hoạt động theo ngày (giờ máy người học): số thẻ đã trả lời, số chủ đề đã học. `code` chỉ còn để đọc dữ liệu cũ (tính năng luyện code đã bỏ).
export type DayLog = { cards: number; topics: number; code: number; done?: string[] };
type Store = { version: 1; nodes: Record<string, Status>; reading: Record<string, Reading>; cards?: Record<string, CardSchedule>; days?: Record<string, DayLog>; learned?: Record<string, number>; plan?: Plan; labs?: Record<string, number[]>; solved?: Record<string, number> };

const KEY = "vinhnq-progress";
const CHANGE = "progresschange";

function emptyStore(): Store {
  return { version: 1, nodes: {}, reading: {} };
}

function isStore(value: unknown): value is Store {
  const store = value as Store;
  return typeof store === "object" && store !== null && store.version === 1 && typeof store.nodes === "object" && typeof store.reading === "object";
}

export function load(): Store {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return isStore(parsed) ? parsed : emptyStore();
  } catch {
    return emptyStore();
  }
}

function save(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Trình duyệt chặn lưu trữ thì tiến độ chỉ sống trong trang hiện tại.
  }
  document.dispatchEvent(new CustomEvent(CHANGE));
}

export function onChange(listener: () => void) {
  document.addEventListener(CHANGE, listener);
}

// Bài đã học: slug → thời điểm đánh dấu. Trạng thái của một chủ đề suy ra từ các bài của nó;
// `nodes` chỉ còn để đọc dữ liệu cũ (chủ đề từng đánh dấu "Đã nắm" thì các bài của nó coi như đã học).
export function isLearned(slug: string) {
  return Boolean(load().learned?.[slug]);
}

export function setLearned(slug: string, learned: boolean) {
  const store = load();
  const map = (store.learned ??= {});
  if (learned === Boolean(map[slug])) return;
  if (learned) map[slug] = Date.now();
  else delete map[slug];
  save(store);
  // Học xong một bài thì tính là có học hôm nay (giữ chuỗi ngày).
  if (learned) logActivity("topics", slug);
}

// Chuyển dữ liệu cũ một lần: chủ đề đã "Đã nắm" → các bài của nó thành đã học.
export function migrateNodes(nodePosts: Record<string, string[]>) {
  const store = load();
  const done = Object.entries(store.nodes).filter(([, status]) => status === "done");
  if (!done.length) return;
  const map = (store.learned ??= {});
  for (const [id] of done) for (const slug of nodePosts[id] ?? []) map[slug] ??= Date.now();
  store.nodes = {};
  save(store);
}

// Bài "Tự tay làm": slug → chỉ số các bước đã tick.
export function labSteps(slug: string) {
  return load().labs?.[slug] ?? [];
}

export function setLabStep(slug: string, index: number, done: boolean) {
  const store = load();
  const labs = (store.labs ??= {});
  const steps = new Set(labs[slug] ?? []);
  if (done) steps.add(index);
  else steps.delete(index);
  labs[slug] = [...steps].sort((a, b) => a - b);
  save(store);
}

const DEFAULT_PLAN: Plan = { perDay: 1, scope: "core" };

export function planOf(): Plan {
  return { ...DEFAULT_PLAN, ...load().plan };
}

export function setPlan(plan: Plan) {
  const store = load();
  store.plan = plan;
  save(store);
}

export function saveReading(slug: string, percent: number) {
  const store = load();
  const previous = store.reading[slug]?.percent ?? 0;
  store.reading[slug] = { percent: Math.max(previous, percent), at: Date.now() };
  save(store);
}

const DAY = 24 * 60 * 60 * 1000;
const BOX_DAYS = [1, 2, 4, 8, 16];

export function scheduleOf(cardId: string): CardSchedule | undefined {
  return load().cards?.[cardId];
}

export function gradeCard(cardId: string, remembered: boolean) {
  const store = load();
  const cards = (store.cards ??= {});
  const box = remembered ? Math.min((cards[cardId]?.box ?? 0) + 1, BOX_DAYS.length) : 1;
  cards[cardId] = { box, due: Date.now() + BOX_DAYS[box - 1] * DAY };
  const day = ((store.days ??= {})[today()] ??= { cards: 0, topics: 0, code: 0 });
  day.cards += 1;
  save(store);
}

export function today(offset = 0) {
  const date = new Date(Date.now() - offset * DAY);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Ghi một hoạt động hôm nay. `key` (ví dụ slug bài) để mỗi thứ chỉ tính một lần trong ngày.
export function logActivity(kind: keyof Omit<DayLog, "done">, key?: string) {
  const store = load();
  const days = (store.days ??= {});
  const day = (days[today()] ??= { cards: 0, topics: 0, code: 0 });
  if (key) {
    const tag = `${kind}:${key}`;
    if (day.done?.includes(tag)) return;
    (day.done ??= []).push(tag);
  }
  day[kind] += 1;
  save(store);
}

export function dayLog(offset = 0): DayLog {
  return load().days?.[today(offset)] ?? { cards: 0, topics: 0, code: 0 };
}

// Chuỗi ngày liên tiếp có học; hôm nay chưa học thì vẫn tính chuỗi tới hôm qua.
export function streak() {
  const days = load().days ?? {};
  const active = (offset: number) => {
    const log = days[today(offset)];
    return Boolean(log && log.cards + log.topics + log.code > 0);
  };
  let count = 0;
  for (let offset = active(0) ? 0 : 1; active(offset); offset++) count++;
  return count;
}

export function exportProgress() {
  const blob = new Blob([JSON.stringify(load(), null, 2)], { type: "application/json" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `vinhnq-progress-${new Date().toISOString().slice(0, 10)}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function importProgress(file: File) {
  const parsed = JSON.parse(await file.text());
  if (!isStore(parsed)) throw new Error("not a progress file");
  save(parsed);
}
