// Số lượt đọc của bài (06/12/2026): API đếm ẩn danh mỗi người một lần mỗi bài mỗi ngày, gộp tổng mỗi 10 phút
// (GET /api/posts/reads → {slug: total}). Dưới ngưỡng thì không hiện gì (không bao giờ hiện "0" hay số lẻ loi).
export const READ_COUNT_MIN = 50;

// Số gọn: vi "950", "1,2k", "12k", "1,5M"; en "950", "1.2k", "12k", "1.5M". null khi dưới ngưỡng hoặc không hợp lệ.
export function formatReadCount(total: number | undefined, locale: "vi" | "en"): string | null {
  if (total === undefined || !Number.isFinite(total) || total < READ_COUNT_MIN) return null;
  const n = Math.floor(total);
  if (n < 1000) return String(n);
  const [value, unit] = n < 999_500 ? [n / 1000, "k"] : [n / 1_000_000, "M"];
  // Một chữ số lẻ dưới 10 (1,2k), số tròn từ 10 trở lên (12k); bỏ ",0".
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  return (locale === "vi" ? text.replace(".", ",") : text) + unit;
}

// Nhãn đầy đủ cho trình đọc màn hình: "1.234 lượt đọc" / "1,234 reads".
export function readCountLabel(total: number, locale: "vi" | "en"): string {
  const n = Math.floor(total).toLocaleString(locale === "vi" ? "vi-VN" : "en-US");
  return locale === "vi" ? `${n} lượt đọc` : `${n} reads`;
}
