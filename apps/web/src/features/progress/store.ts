import { foodLeft } from "@/features/pet/garden";
import { dayKey, DAY_MS, isDue, nextSchedule } from "./leitner";
import { hasLegacyQuestions, migrateLegacyQuestions, type LegacyQuestionMap } from "./migrate";
import { emptyDay, emptyStore, isStore, STORAGE_KEY, type DayLog, type Plan, type Store } from "./schema";

// Kho tiến độ phía trình duyệt: đọc/ghi localStorage (khoá của bản cũ), báo cho mọi nơi đang nghe khi đổi.
// Chạy được hoàn toàn khi chưa đăng nhập; đăng nhập thì sync.ts gộp với server và đẩy thay đổi lên.
type Listener = () => void;

const listeners = new Set<Listener>();
const writeListeners = new Set<(store: Store) => void>();
const SERVER_SNAPSHOT: Store = emptyStore();
let current: Store | null = null;
// Sự kiện của bản cũ; giữ để mã nào còn nghe "progresschange" vẫn chạy.
const CHANGE_EVENT = "progresschange";

function readStorage(): Store {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return isStore(parsed) ? parsed : emptyStore();
  } catch {
    return emptyStore();
  }
}

function notify() {
  for (const listener of listeners) listener();
  document.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

// Tab khác ghi thì đọc lại; tab đó tự đẩy lên server, tab này không đẩy lại.
function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  current = readStorage();
  notify();
  migrateLater();
}

export function getProgress(): Store {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  if (!current) {
    current = readStorage();
    window.addEventListener("storage", onStorage);
    migrateLater();
  }
  return current;
}

// Bản rỗng cố định dùng khi render trên server (cho useSyncExternalStore).
export function getServerProgress(): Store {
  return SERVER_SNAPSHOT;
}

export function subscribeProgress(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Nghe các lần ghi do người dùng làm trên máy này (sync.ts dùng để đẩy lên server).
export function onLocalWrite(listener: (store: Store) => void) {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}

function commit(next: Store, isLocalChange: boolean) {
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Trình duyệt chặn lưu trữ thì tiến độ chỉ sống trong trang hiện tại.
  }
  notify();
  if (isLocalChange) for (const listener of writeListeners) listener(next);
}

// Sửa tiến độ: hàm nhận một bản sao để sửa thẳng. Mọi thao tác ghi đều đi qua đây.
export function updateProgress(mutate: (draft: Store) => void) {
  const draft = structuredClone(getProgress());
  mutate(draft);
  commit(draft, true);
}

// Thay cả kho bằng bản đã gộp với server (không tính là thay đổi mới của người dùng).
export function replaceProgress(store: Store) {
  commit(store, false);
  migrateLater();
}

// Tiến độ của câu hỏi cũ (khoá "interview-…") chuyển sang bộ câu hỏi mới ngay sau khi đọc hoặc gộp với server.
// Bảng chuyển (~200 KB) chỉ tải khi kho còn khoá cũ, nên người mới không phải tải. Ghi lại như thay đổi của người dùng
// để đồng bộ đẩy bản đã chuyển lên tài khoản.
let isMigrating = false;
function migrateLater() {
  if (isMigrating || !current || !hasLegacyQuestions(current)) return;
  isMigrating = true;
  import("./legacy-question-map.json")
    .then((module) => {
      const before = getProgress();
      const after = migrateLegacyQuestions(before, module.default as LegacyQuestionMap);
      if (after !== before) commit(after, true);
    })
    .catch(() => {
      // Tải bảng lỗi (mất mạng): lần đọc sau thử lại, tiến độ cũ vẫn còn nguyên.
    })
    .finally(() => {
      isMigrating = false;
    });
}

function dayOf(draft: Store, now: number): DayLog {
  return ((draft.days ??= {})[dayKey(now)] ??= emptyDay());
}

// Trả lời một thẻ: lên hộp khi nhớ, về hộp 1 khi quên, và tính một thẻ vào hôm nay.
export function gradeCard(cardId: string, remembered: boolean, now = Date.now()) {
  updateProgress((draft) => {
    const cards = (draft.cards ??= {});
    const wasDue = isDue(cards[cardId], now);
    cards[cardId] = nextSchedule(cards[cardId], remembered, now);
    dayOf(draft, now).cards += 1;
    // Vườn linh thú: nhớ một câu đúng hạn thì hái được một phần ăn. Chỉ khi đã mở vườn; lịch ôn không đổi.
    if (draft.garden && wasDue && remembered) draft.garden.got[dayKey(now)] = (draft.garden.got[dayKey(now)] ?? 0) + 1;
  });
}

// Vườn linh thú: lần đầu mở trang thì tạo vườn trống; chọn con để nuôi; cho ăn một phần (hết đồ ăn thì thôi).
export function openGarden() {
  if (!getProgress().garden) updateProgress((draft) => void (draft.garden ??= { got: {}, fed: {} }));
}

export function pickPet(id: string, now = Date.now()) {
  updateProgress((draft) => {
    (draft.garden ??= { got: {}, fed: {} }).pick = { id, at: now };
  });
}

export function feedPet(id: string, now = Date.now()): boolean {
  if (foodLeft(getProgress().garden) <= 0) return false;
  updateProgress((draft) => {
    const garden = (draft.garden ??= { got: {}, fed: {} });
    const key = `${dayKey(now)}:${id}`;
    garden.fed[key] = (garden.fed[key] ?? 0) + 1;
  });
  return true;
}

// Đưa nhiều câu vào Ôn lại một lượt (Hồ sơ dự án: các câu "Chưa"): cùng lịch với trả lời "quên" (hộp 1, quay lại sau
// 1 ngày) nhưng không tính là thẻ đã ôn hôm nay, vì người dùng chưa ôn câu nào.
export function queueForReview(cardIds: string[], now = Date.now()) {
  if (cardIds.length === 0) return;
  updateProgress((draft) => {
    const cards = (draft.cards ??= {});
    for (const id of cardIds) cards[id] = nextSchedule(cards[id], false, now);
  });
}

// Tự chấm một câu phỏng vấn thử (1–5): giữ điểm gần nhất của câu đó và tính vào hôm nay.
export function scoreInterview(cardId: string, score: number, now = Date.now()) {
  const clamped = Math.min(5, Math.max(1, Math.round(score)));
  updateProgress((draft) => {
    (draft.interview ??= {})[cardId] = { score: clamped, at: now };
    const day = dayOf(draft, now);
    day.interviews = (day.interviews ?? 0) + 1;
  });
}

// Ghi một hoạt động hôm nay. `key` (ví dụ slug bài) để mỗi thứ chỉ tính một lần trong ngày.
export function logActivity(kind: "cards" | "topics" | "interviews", key?: string, now = Date.now()) {
  updateProgress((draft) => {
    const day = dayOf(draft, now);
    if (key) {
      const tag = `${kind}:${key}`;
      if (day.done?.includes(tag)) return;
      (day.done ??= []).push(tag);
    }
    day[kind] = (day[kind] ?? 0) + 1;
  });
}

export function setLearned(slug: string, learned: boolean, now = Date.now()) {
  if (learned === Boolean(getProgress().learned?.[slug])) return;
  updateProgress((draft) => {
    const map = (draft.learned ??= {});
    if (learned) map[slug] = now;
    else delete map[slug];
  });
  if (learned) logActivity("topics", slug, now);
}

// Bài học "Học từ số 0": đánh dấu xong (giữ lần xong đầu tiên) và tính vào hôm nay.
export function setLessonDone(slug: string, isDone: boolean, now = Date.now()) {
  if (isDone === (getProgress().lessons?.[slug] !== undefined)) return;
  updateProgress((draft) => {
    const map = (draft.lessons ??= {});
    if (isDone) map[slug] = now;
    else delete map[slug];
  });
  if (isDone) logActivity("topics", `lesson:${slug}`, now);
}

// Lưu / bỏ lưu một bài hay câu hỏi (khoá xem savedKey ở features/me/saved.ts). Bỏ lưu để lại tombstone cho việc gộp.
export function setSaved(key: string, saved: boolean, now = Date.now()) {
  const mark = getProgress().saved?.[key];
  if (saved === Boolean(mark && !mark.off)) return;
  updateProgress((draft) => {
    (draft.saved ??= {})[key] = saved ? { at: now } : { at: now, off: true };
  });
}

export function saveReading(slug: string, percent: number, now = Date.now()) {
  updateProgress((draft) => {
    const previous = draft.reading[slug]?.percent ?? 0;
    draft.reading[slug] = { percent: Math.max(previous, percent), at: now };
  });
}

export function setLabStep(slug: string, index: number, done: boolean) {
  updateProgress((draft) => {
    const labs = (draft.labs ??= {});
    const steps = new Set(labs[slug] ?? []);
    if (done) steps.add(index);
    else steps.delete(index);
    labs[slug] = [...steps].sort((a, b) => a - b);
  });
}

// Code của bài tập chạy được: giữ bản sau cùng (cắt ở 20 KB để kho tiến độ không phình). Không đổi thì không ghi.
export const MAX_SAVED_CODE = 20_000;

export function saveCode(slug: string, source: string, now = Date.now()) {
  const trimmed = source.slice(0, MAX_SAVED_CODE);
  if (getProgress().code?.[slug]?.source === trimmed) return;
  updateProgress((draft) => {
    (draft.code ??= {})[slug] = { source: trimmed, at: now };
  });
}

// Mô phỏng: nhớ bước xa nhất đã xem của một luồng (chỉ ghi khi tiến xa hơn, để tua lại không ghi gì).
export function saveSimStep(flow: string, step: number, now = Date.now()) {
  if ((getProgress().sims?.[flow]?.step ?? 0) >= step) return;
  updateProgress((draft) => {
    (draft.sims ??= {})[flow] = { step, at: now };
  });
}

// Bài nộp qua hết test: ghi lần đầu, không ghi đè.
export function markSolved(slug: string, now = Date.now()) {
  if (getProgress().solved?.[slug]) return;
  updateProgress((draft) => {
    (draft.solved ??= {})[slug] = now;
  });
}

const DEFAULT_PLAN: Plan = { perDay: 1, scope: "core" };

export function planOf(store: Store = getProgress()): Plan {
  return { ...DEFAULT_PLAN, ...store.plan };
}

export function setPlan(plan: Plan, now = Date.now()) {
  updateProgress((draft) => {
    draft.plan = plan;
    draft.planAt = now;
  });
}

// Đọc (thuần, nhận kho làm tham số để dùng được với useProgress()).
export function dayLog(store: Store, offset = 0, now = Date.now()): DayLog {
  return store.days?.[dayKey(now - offset * DAY_MS)] ?? emptyDay();
}

function isActive(log: DayLog | undefined) {
  return Boolean(log && (log.cards ?? 0) + (log.topics ?? 0) + (log.code ?? 0) + (log.interviews ?? 0) > 0);
}

// Chuỗi ngày liên tiếp có học; hôm nay chưa học thì vẫn tính chuỗi tới hôm qua.
export function streak(store: Store, now = Date.now()) {
  const days = store.days ?? {};
  const active = (offset: number) => isActive(days[dayKey(now - offset * DAY_MS)]);
  let count = 0;
  for (let offset = active(0) ? 0 : 1; active(offset); offset++) count++;
  return count;
}
