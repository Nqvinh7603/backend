import type { Locale } from "./i18n";

// Ngày trong bộ chọn ngày (components/ui/date-picker.tsx) là chuỗi "yyyy-MM-dd" như <input type="date"> cũ,
// nên URL (?from=&to=) và body gửi API không đổi. Date chỉ dùng bên trong lịch, luôn là nửa đêm giờ máy.

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = { vi: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"], en: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] } satisfies Record<Locale, string[]>;
const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-12-09" → Date nửa đêm giờ máy; chuỗi rỗng hay sai (2026-02-30) → undefined. */
export function parseDay(value: string | null | undefined): Date | undefined {
  const match = value ? DAY.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

/** Date → "yyyy-MM-dd" theo giờ máy. */
export function toDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-12-09" → vi "09/12/2026", en "Dec 9, 2026"; sai → "". */
export function formatDay(value: string, locale: Locale): string {
  const date = parseDay(value);
  if (!date) return "";
  if (locale === "vi") return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  return `${MONTHS_EN[date.getMonth()].slice(0, 3)} ${date.getDate()}, ${date.getFullYear()}`;
}

/** Chữ trên nút của bộ chọn khoảng: "09/12/2026 – 15/12/2026", một ngày thì một ngày, thiếu đầu nào thì "Từ …" / "Đến …". */
export function formatRange(from: string, to: string, locale: Locale): string {
  const [start, end] = [formatDay(from, locale), formatDay(to, locale)];
  if (start && end) return from === to ? start : `${start} – ${end}`;
  if (start) return locale === "vi" ? `Từ ${start}` : `From ${start}`;
  if (end) return locale === "vi" ? `Đến ${end}` : `Until ${end}`;
  return "";
}

/** Tiêu đề tháng trên lịch: vi "Tháng 12, 2026", en "December 2026". */
export function formatMonthCaption(date: Date, locale: Locale): string {
  return locale === "vi" ? `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}` : `${MONTHS_EN[date.getMonth()]} ${date.getFullYear()}`;
}

/** Nhãn thứ ngắn: vi T2…T7, CN; en Mo…Su. */
export function formatWeekdayShort(date: Date, locale: Locale): string {
  return WEEKDAYS[locale][date.getDay()];
}

/** Tuần bắt đầu thứ Hai ở tiếng Việt, Chủ nhật ở tiếng Anh (en-US). */
export function weekStartsOn(locale: Locale): 0 | 1 {
  return locale === "vi" ? 1 : 0;
}

/** Ngày nằm trong [min, max] (chuỗi "yyyy-MM-dd" so sánh được theo thứ tự chữ). */
export function isDayAllowed(value: string, min?: string, max?: string): boolean {
  return Boolean(parseDay(value)) && (!min || value >= min) && (!max || value <= max);
}

export const RANGE_PRESETS = ["today", "last7", "last30", "thisMonth", "lastMonth"] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number];
export type DayRange = { from: string; to: string };

export const PRESET_LABELS = {
  vi: { today: "Hôm nay", last7: "7 ngày qua", last30: "30 ngày qua", thisMonth: "Tháng này", lastMonth: "Tháng trước" },
  en: { today: "Today", last7: "Last 7 days", last30: "Last 30 days", thisMonth: "This month", lastMonth: "Last month" },
} satisfies Record<Locale, Record<RangePreset, string>>;

/** Khoảng của một mốc nhanh, tính cả hai đầu. "7 ngày qua" gồm hôm nay và 6 ngày trước; tháng là trọn tháng. */
export function presetRange(preset: RangePreset, today: Date): DayRange {
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()];
  const at = (y: number, m: number, d: number) => toDay(new Date(y, m, d));
  switch (preset) {
    case "today":
      return { from: at(year, month, day), to: at(year, month, day) };
    case "last7":
      return { from: at(year, month, day - 6), to: at(year, month, day) };
    case "last30":
      return { from: at(year, month, day - 29), to: at(year, month, day) };
    case "thisMonth":
      return { from: at(year, month, 1), to: at(year, month + 1, 0) };
    case "lastMonth":
      return { from: at(year, month - 1, 1), to: at(year, month, 0) };
  }
}

/** Ghép hai lần bấm thành khoảng, đầu nhỏ trước. */
export function orderRange(first: string, second: string): DayRange {
  return first <= second ? { from: first, to: second } : { from: second, to: first };
}
