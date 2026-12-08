// "Đang online" kiểu Messenger (08/12/2026): phần thuần, có test. Web của người đã đăng nhập gửi nhịp mỗi 60 giây khi tab
// đang hiện (presence-heartbeat.tsx); API coi là online khi nhịp cuối trong 2 phút. Tắt thì hiện "5 phút trước".
import type { Locale } from "@/lib/i18n";

export const HEARTBEAT_MS = 60_000;
export const ONLINE_WINDOW_MS = 2 * 60_000;
// Số "N người đang ôn" ở trang chủ chỉ hiện từ 3 người: ít hơn thì trông vắng, phản tác dụng.
export const STUDYING_NOW_MIN = 3;
// Quá 7 ngày thì "x ngày trước" không còn giúp gì: bảng quay về ngày hoạt động.
const RELATIVE_MAX_DAYS = 7;

const strings = {
  vi: {
    online: "Đang online",
    justNow: "Vừa xong",
    minutes: (n: number) => `${n} phút trước`,
    hours: (n: number) => `${n} giờ trước`,
    days: (n: number) => `${n} ngày trước`,
    studyingNow: (n: string) => `${n} người đang ôn`,
    filter: "Hoạt động",
    filterOptions: { all: "Tất cả", online: "Đang online" },
    onlineCount: (n: string) => `Đang online: ${n}`,
    summaryOnline: (n: string) => `${n} người đang online · vừa hoạt động trước`,
  },
  en: {
    online: "Online now",
    justNow: "Just now",
    minutes: (n: number) => (n === 1 ? "1 minute ago" : `${n} minutes ago`),
    hours: (n: number) => (n === 1 ? "1 hour ago" : `${n} hours ago`),
    days: (n: number) => (n === 1 ? "1 day ago" : `${n} days ago`),
    studyingNow: (n: string) => `${n} people studying now`,
    filter: "Activity",
    filterOptions: { all: "All", online: "Online now" },
    onlineCount: (n: string) => `Online now: ${n}`,
    summaryOnline: (n: string) => `${n} online · most recent first`,
  },
};

export type PresenceStrings = (typeof strings)["vi"];

export function presenceStrings(locale: Locale): PresenceStrings {
  return strings[locale];
}

// Online khi nhịp cuối trong 2 phút. API đã tính sẵn cờ online (theo giờ máy chủ); hàm này để dự phòng và để test.
export function isOnline(lastSeenAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastSeenAt) return false;
  const seen = Date.parse(lastSeenAt);
  return Number.isFinite(seen) && now - seen < ONLINE_WINDOW_MS;
}

// "5 phút trước", "2 giờ trước", "3 ngày trước"; null khi chưa có nhịp, ngày hỏng hoặc quá 7 ngày (gọi bên ngoài tự in ngày).
// Giờ máy hơi lệch (nhịp "ở tương lai") tính là vừa xong.
export function seenAgo(locale: Locale, lastSeenAt: string | null | undefined, now = Date.now()): string | null {
  if (!lastSeenAt) return null;
  const seen = Date.parse(lastSeenAt);
  if (!Number.isFinite(seen)) return null;
  const text = strings[locale];
  const minutes = Math.floor(Math.max(0, now - seen) / 60_000);
  if (minutes < 1) return text.justNow;
  if (minutes < 60) return text.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return text.hours(hours);
  const days = Math.floor(hours / 24);
  return days <= RELATIVE_MAX_DAYS ? text.days(days) : null;
}

// Chữ của cột Hoạt động: "Đang online" khi online, không thì "x phút trước"; null = để bảng in ngày hoạt động như cũ.
export function presenceLabel(locale: Locale, person: { online?: boolean; presenceAt?: string | null }, now = Date.now()): string | null {
  if (person.online ?? isOnline(person.presenceAt, now)) return strings[locale].online;
  return seenAgo(locale, person.presenceAt, now);
}

// "12 người đang ôn"; null khi dưới 3 người hoặc số không hợp lệ (khối ẩn hẳn).
export function studyingNowLabel(locale: Locale, count: number | null | undefined): string | null {
  if (typeof count !== "number" || !Number.isFinite(count) || count < STUDYING_NOW_MIN) return null;
  return strings[locale].studyingNow(new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(count));
}
