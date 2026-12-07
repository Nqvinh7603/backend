import type { Locale } from "@/lib/i18n";

// Chữ ngắn cho trang tổng quan "Bảng của tôi": hạn của thẻ ở dải "Sắp đến hạn" và "Mở … trước" ở chân ô bảng.
// Ngày dạng "YYYY-MM-DD" (ngày địa phương), so theo lịch chứ không theo giờ.

const DAY = 86_400_000;

function dayNumber(iso: string): number {
  return Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY);
}

// Số ngày từ hôm nay tới hạn: âm là đã quá hạn.
export function daysUntil(due: string, today: string): number {
  return dayNumber(due) - dayNumber(today);
}

// "09/12" (vi) hoặc "Dec 9" (en).
export function dayMonth(iso: string, locale: Locale): string {
  if (locale !== "en") return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

export type DueTone = "overdue" | "soon" | "later";

// Quá hạn đỏ, hôm nay/ngày mai vàng, xa hơn trung tính (khớp màu huy hiệu hạn trên thẻ).
export function dueTone(due: string, today: string): DueTone {
  const days = daysUntil(due, today);
  return days < 0 ? "overdue" : days <= 1 ? "soon" : "later";
}

export function dueText(due: string, today: string, locale: Locale): string {
  const days = daysUntil(due, today);
  const en = locale === "en";
  if (days < 0) return en ? `Overdue ${-days} ${-days === 1 ? "day" : "days"}` : `Quá hạn ${-days} ngày`;
  if (days === 0) return en ? "Today" : "Hôm nay";
  if (days === 1) return en ? "Tomorrow" : "Ngày mai";
  return dayMonth(due, locale);
}

// "Mở hôm nay", "Mở 3 ngày trước", "Opened 2 weeks ago"; chưa mở lần nào thì "Chưa mở".
export function openedText(lastOpenedAt: string | null, today: string, locale: Locale): string {
  const en = locale === "en";
  if (!lastOpenedAt) return en ? "Not opened yet" : "Chưa mở";
  const days = Math.max(0, dayNumber(today) - dayNumber(localDay(lastOpenedAt)));
  if (days === 0) return en ? "Opened today" : "Mở hôm nay";
  if (days === 1) return en ? "Opened yesterday" : "Mở hôm qua";
  if (days < 14) return en ? `Opened ${days} days ago` : `Mở ${days} ngày trước`;
  if (days < 60) {
    const weeks = Math.floor(days / 7);
    return en ? `Opened ${weeks} weeks ago` : `Mở ${weeks} tuần trước`;
  }
  const months = Math.floor(days / 30);
  return en ? `Opened ${months} months ago` : `Mở ${months} tháng trước`;
}

// Thời điểm ISO đổi sang ngày địa phương "YYYY-MM-DD".
function localDay(instant: string): string {
  const date = new Date(instant);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
