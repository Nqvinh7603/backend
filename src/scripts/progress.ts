// Tiến độ học chỉ lưu trong trình duyệt (localStorage). Xuất/nhập file JSON để mang sang máy khác.
export type Status = "todo" | "doing" | "done";
type Reading = { percent: number; at: number };
// Lịch ôn thẻ theo hộp Leitner: nhớ thì lên hộp, giãn lịch gấp đôi; quên thì về hộp 1.
type CardSchedule = { box: number; due: number };
type Store = { version: 1; nodes: Record<string, Status>; reading: Record<string, Reading>; cards?: Record<string, CardSchedule> };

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
  save(store);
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
