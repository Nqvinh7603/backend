import { localePath, type Locale } from "@/lib/i18n";

// Tiện ích thuần cho tab Pro và Cảnh báo (có test): định dạng tiền, ngày, chi tiết cảnh báo, đường dẫn câu hỏi.

// 79000 → "79.000đ" (cả hai ngôn ngữ: giá bán bằng VND).
export function formatVnd(amount: number) {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(amount)}đ`;
}

export function formatDate(locale: Locale, value: string | null | undefined, withTime = false) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(date);
}

// Ô ngày (input type=date) → "YYYY-MM-DD" hay undefined khi để trống / sai dạng.
export function dateParam(value: string) {
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

// Hôm nay theo giờ máy, dạng YYYY-MM-DD: làm min cho ô chọn ngày hết hạn.
export function todayParam(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Chi tiết cảnh báo: chuỗi giữ nguyên, object thành các cặp "khoá: giá trị" dễ đọc (camelCase → chữ thường cách nhau).
export function detailEntries(detail: unknown): [string, string][] {
  if (detail == null || detail === "") return [];
  let value = detail;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [["", value as string]];
    }
  }
  if (typeof value !== "object" || value === null) return [["", String(value)]];
  if (Array.isArray(value)) return [["", value.map(String).join(", ")]];
  return Object.entries(value as Record<string, unknown>).map(([key, entry]) => [humanKey(key), Array.isArray(entry) ? entry.map(String).join(", ") : typeof entry === "object" && entry !== null ? JSON.stringify(entry) : String(entry)]);
}

function humanKey(key: string) {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
}

// "topic/slug" → /interview/topic/slug/ (hoặc /en/…); chuỗi lạ thì về trang Phỏng vấn.
export function questionLink(locale: Locale, question: string) {
  const [topic, slug] = question.split("/");
  return localePath(locale, topic && slug ? `/interview/${topic}/${slug}/` : "/interview/");
}

// Thêm tham số vào đường dẫn API, bỏ giá trị rỗng.
export function withQuery(path: string, params: Record<string, string | null | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

// Số ngày Pro kèm lời mời: rỗng = không hết hạn (null); ngoài 1–3650 hay không phải số nguyên = lỗi.
export function parseProDays(value: string): { ok: true; days: number | null } | { ok: false } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, days: null };
  const days = Number(trimmed);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? { ok: true, days } : { ok: false };
}

// Thời hạn chọn nhanh ở hộp Cấp Pro. Mặc định 7 ngày (29/12/2026): trước đó ô ngày để trống nghĩa là tặng Pro không hết hạn, rất dễ bấm nhầm.
export const GRANT_TERMS = ["1", "7", "30", "date", "forever"] as const;
export type GrantTerm = (typeof GRANT_TERMS)[number];
export function grantExpiry(term: GrantTerm, date: string, now = new Date()): string {
  if (term === "forever") return "";
  if (term === "date") return date;
  return todayParam(new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(term)));
}

// Số ngày Pro của một lần cấp mới (từ hôm nay đến hết ngày hết hạn, như mail phía API, ít nhất 1); null = không hết hạn
// hoặc ngày sai dạng. Chỉ để xem trước tiêu đề mail trong hộp Cấp Pro.
export function grantDays(expiresAt: string, now = new Date()): number | null {
  const end = dateParam(expiresAt);
  if (!end) return null;
  const [y, m, d] = end.split("-").map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  return Math.max(1, days);
}
