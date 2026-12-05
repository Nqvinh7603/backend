import type { CardSummary } from "./types";

// Lọc thẻ trên bảng (chỉ ở trình duyệt, như nút "Lọc" của Trello): nhãn OR nhãn, hạn OR hạn, giữa các nhóm là AND.
export type DueFilter = "overdue" | "week" | "none" | "done";
export type CardFilter = { labels: number[]; due: DueFilter[]; text: string };
export const EMPTY_FILTER: CardFilter = { labels: [], due: [], text: "" };

// Hạn của thẻ so với hôm nay (ngày địa phương "YYYY-MM-DD"): xong (xanh), quá hạn (đỏ), sắp tới hạn trong 1 ngày (vàng), còn xa.
export type DueState = "done" | "overdue" | "soon" | "later";

export function todayIso(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function dueState(card: Pick<CardSummary, "dueDate" | "done">, today: string): DueState | null {
  if (!card.dueDate) return null;
  if (card.done) return "done";
  if (card.dueDate < today) return "overdue";
  if (card.dueDate <= addDays(today, 1)) return "soon";
  return "later";
}

// So khớp không phân biệt hoa thường và dấu tiếng Việt ("phong van" khớp "Phỏng vấn").
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

export function matchesFilter(card: CardSummary, filter: CardFilter, today: string): boolean {
  if (filter.labels.length && !filter.labels.some((id) => card.labelIds.includes(id))) return false;
  if (filter.due.length) {
    const state = dueState(card, today);
    const hit = filter.due.some((due) => {
      if (due === "none") return !card.dueDate;
      if (due === "done") return card.done;
      if (due === "overdue") return state === "overdue";
      return !!card.dueDate && !card.done && card.dueDate >= today && card.dueDate <= addDays(today, 7);
    });
    if (!hit) return false;
  }
  const text = filter.text.trim();
  if (text && !fold(card.title).includes(fold(text))) return false;
  return true;
}

export function activeFilterCount(filter: CardFilter): number {
  return filter.labels.length + filter.due.length + (filter.text.trim() ? 1 : 0);
}
