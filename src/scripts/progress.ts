// Tiến độ học chỉ lưu trong trình duyệt (localStorage). Xuất/nhập file JSON để mang sang máy khác.
export type Status = "todo" | "doing" | "done";
type Reading = { percent: number; at: number };
// Lịch ôn thẻ theo hộp Leitner: nhớ thì lên hộp, giãn lịch gấp đôi; quên thì về hộp 1.
type CardSchedule = { box: number; due: number };
// Hoạt động theo ngày (giờ máy người học): số thẻ đã trả lời, số bài học xong bộ thẻ, số bài code đã giải.
export type DayLog = { cards: number; topics: number; code: number; done?: string[] };
type Store = { version: 1; nodes: Record<string, Status>; reading: Record<string, Reading>; cards?: Record<string, CardSchedule>; days?: Record<string, DayLog>; solved?: Record<string, number> };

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

export function statusOf(nodeId: string): Status {
  return load().nodes[nodeId] ?? "todo";
}

export function setStatus(nodeIds: string[], status: Status) {
  const store = load();
  for (const id of nodeIds) {
    if (status === "todo") delete store.nodes[id];
    else store.nodes[id] = status;
  }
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

// Ghi một hoạt động hôm nay. `key` (ví dụ slug bài, id bài code) để mỗi thứ chỉ tính một lần trong ngày.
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

// Bài luyện code đã giải: id → thời điểm đánh dấu.
export function isSolved(id: string) {
  return Boolean(load().solved?.[id]);
}

export function markSolved(id: string) {
  const store = load();
  (store.solved ??= {})[id] = Date.now();
  save(store);
  logActivity("code", id);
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

// Menu chọn trạng thái: nút [data-status-menu] chứa danh sách [role=menu] và mục [data-status].
// `data-nodes` trên khung là các id chủ đề mà menu cập nhật.
export function bindStatusMenus(root: ParentNode = document) {
  for (const menu of root.querySelectorAll<HTMLElement>("[data-status-menu]")) {
    const button = menu.querySelector<HTMLButtonElement>("[data-status-button]")!;
    const list = menu.querySelector<HTMLElement>("[role=menu]")!;
    const nodeIds = (menu.dataset.nodes ?? "").split(" ").filter(Boolean);
    const render = () => {
      const current = statusOf(nodeIds[0]);
      menu.dataset.current = current;
      for (const item of list.querySelectorAll<HTMLElement>("[data-status]")) item.setAttribute("aria-checked", String(item.dataset.status === current));
    };
    const close = () => {
      list.hidden = true;
      button.setAttribute("aria-expanded", "false");
    };
    button.addEventListener("click", () => {
      const isOpen = list.hidden;
      document.dispatchEvent(new CustomEvent("closemenus"));
      list.hidden = !isOpen;
      button.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) list.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    });
    for (const item of list.querySelectorAll<HTMLButtonElement>("[data-status]")) {
      item.addEventListener("click", () => {
        setStatus(nodeIds, item.dataset.status as Status);
        close();
        button.focus();
      });
    }
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !list.hidden) {
        close();
        button.focus();
      }
    });
    document.addEventListener("closemenus", close);
    document.addEventListener("click", (event) => {
      if (!menu.contains(event.target as Node)) close();
    });
    onChange(render);
    render();
  }
}
