// Phần thuần của tab Metrics và Logs (không React): trục thời gian, thang giá trị, lọc log. Test: telemetry.test.ts.
import type { LogEntry, LogLevel, MetricPanel, Metrics } from "./types";

export const LOG_LEVELS: LogLevel[] = ["ERROR", "WARN", "INFO", "DEBUG"];

// ---- Metrics ----

export const pointCount = (metrics: Metrics) => Math.max(0, ...metrics.panels.flatMap((panel) => panel.series.map((series) => series.values.length)));
export const timeAt = (metrics: Metrics, index: number) => Date.parse(metrics.start) + index * metrics.stepSec * 1000;
// Chỉ số điểm gần nhất với một mốc giờ, kẹp trong [0, n-1].
export function indexAt(metrics: Metrics, ms: number) {
  const n = pointCount(metrics);
  const raw = Math.round((ms - Date.parse(metrics.start)) / (metrics.stepSec * 1000));
  return Math.min(Math.max(raw, 0), Math.max(0, n - 1));
}

// Bước "đẹp" 1 / 2 / 2,5 / 5 × 10^k: trục y bắt đầu từ 0 (đường biểu diễn lượng, không phóng đại dao động nhỏ).
export function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / (target + 1);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((candidate) => candidate >= rough) ?? 10 * power;
  const ticks: number[] = [];
  for (let value = 0; value < max + step * 0.999; value += step) ticks.push(Number(value.toFixed(10)));
  return ticks;
}

// Trần của trục y: giá trị lớn nhất của mọi đường và ngưỡng cảnh báo, làm tròn lên một bước đẹp.
export function panelTicks(panel: MetricPanel) {
  const max = Math.max(panel.threshold ?? 0, ...panel.series.flatMap((series) => series.values));
  return niceTicks(max);
}

export function formatValue(value: number, unit: string, locale: string) {
  const digits = Math.abs(value) >= 100 || Number.isInteger(value) ? 0 : 1;
  const number = value.toLocaleString(locale === "en" ? "en-US" : "vi-VN", { maximumFractionDigits: digits });
  if (unit === "%") return `${number}%`;
  if (unit === "ms" || unit === "s" || unit === "MB" || unit === "GB") return `${number} ${unit}`;
  return number;
}

// Giờ của sự cố hiện theo UTC (postmortem, log đều ghi UTC): HH:mm hoặc HH:mm:ss.
export function clockUtc(ms: number, seconds = false) {
  const iso = new Date(ms).toISOString();
  return seconds ? iso.slice(11, 19) : iso.slice(11, 16);
}

// ---- Logs ----

export type LogFilter = { levels: ReadonlySet<LogLevel>; logger: string | null; query: string; from: number | null; to: number | null };

export function levelCounts(entries: readonly LogEntry[]) {
  const counts: Record<LogLevel, number> = { ERROR: 0, WARN: 0, INFO: 0, DEBUG: 0 };
  for (const entry of entries) counts[entry.level] = (counts[entry.level] ?? 0) + 1;
  return counts;
}

// Logger kèm số dòng, nhiều trước (cùng số thì theo tên).
export function loggerCounts(entries: readonly LogEntry[]) {
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.logger, (counts.get(entry.logger) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([logger, count]) => ({ logger, count }));
}

// Tìm không phân biệt hoa thường trong message, logger, thread, traceId và stack trace. Khoảng giờ gồm cả hai đầu.
export function filterLogs(entries: readonly LogEntry[], filter: LogFilter): LogEntry[] {
  const query = filter.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (!filter.levels.has(entry.level)) return false;
    if (filter.logger && entry.logger !== filter.logger) return false;
    if (filter.from !== null || filter.to !== null) {
      const at = Date.parse(entry.ts);
      if (filter.from !== null && at < filter.from) return false;
      if (filter.to !== null && at > filter.to) return false;
    }
    if (!query) return true;
    return [entry.message, entry.logger, entry.thread, entry.traceId ?? "", entry.stack ?? ""].some((field) => field.toLowerCase().includes(query));
  });
}

// Tách chữ thành đoạn khớp / không khớp để tô (không dùng regex từ chữ người dùng gõ).
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];
  const parts: { text: string; match: boolean }[] = [];
  const haystack = text.toLowerCase();
  let at = 0;
  for (let found = haystack.indexOf(needle); found >= 0; found = haystack.indexOf(needle, found + needle.length)) {
    if (found > at) parts.push({ text: text.slice(at, found), match: false });
    parts.push({ text: text.slice(found, found + needle.length), match: true });
    at = found + needle.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}

// Vị trí dòng đầu tiên có giờ ≥ mốc (log đã xếp theo giờ); hết danh sách thì dòng cuối. Dùng cho "Tới lúc báo động".
export function firstIndexAtOrAfter(entries: readonly LogEntry[], ms: number) {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (Date.parse(entries[mid].ts) < ms) low = mid + 1;
    else high = mid;
  }
  return Math.min(low, Math.max(0, entries.length - 1));
}

// Danh sách ảo với dòng cao khác nhau (dòng đang mở cao hơn): offsets[i] = mép trên của dòng i, offsets[n] = tổng chiều cao.
export function rowOffsets(heights: readonly number[]) {
  const offsets = new Array<number>(heights.length + 1);
  offsets[0] = 0;
  for (let i = 0; i < heights.length; i++) offsets[i + 1] = offsets[i] + heights[i];
  return offsets;
}

// Các dòng [first, last) giao với khung nhìn, thêm vài dòng đệm hai đầu.
export function visibleRange(offsets: readonly number[], scrollTop: number, viewport: number, overscan = 10) {
  const total = offsets.length - 1;
  const rowAt = (y: number) => {
    let low = 0;
    let high = total;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (offsets[mid + 1] <= y) low = mid + 1;
      else high = mid;
    }
    return low;
  };
  const first = Math.max(0, rowAt(scrollTop) - overscan);
  const last = Math.min(total, rowAt(scrollTop + viewport) + 1 + overscan);
  return { first, last };
}
