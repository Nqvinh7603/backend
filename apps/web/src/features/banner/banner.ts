// Banner trên đầu trang (phần thuần): dạng dữ liệu của GET /api/banner, link an toàn, khi nào hiện, khoá nhớ đã đóng.
import type { Locale } from "@/lib/i18n";

export type SiteBanner = { id: number; textVi: string; textEn: string; link?: string | null; startsAt?: string | null; endsAt?: string | null };

// Tag cache của bản đọc trên server; admin lưu banner thì làm mới tag này.
export const BANNER_TAG = "site-banner";
// localStorage: id banner người xem đã đóng (mỗi trình duyệt). Banner mới (id khác) hiện lại.
export const BANNER_DISMISS_KEY = "sr-banner-dismissed";

// Chỉ đường dẫn tương đối trong site: "/me/pro/?voucher=TET20". Không "//host", không "\", không "javascript:".
export function isSafeLink(link: string | null | undefined): link is string {
  if (!link || link.length > 300) return false;
  if (!link.startsWith("/") || link.startsWith("//") || link.startsWith("/\\")) return false;
  return !/[\s\\\u0000-\u001f]/.test(link);
}

// Link đã kèm /en cho trang tiếng Anh (link admin nhập là đường dẫn tiếng Việt, không tiền tố).
export function localizedLink(locale: Locale, link: string) {
  if (locale === "vi" || link === "/en" || link.startsWith("/en/") || link.startsWith("/en?")) return link;
  return `/en${link}`;
}

export function bannerText(banner: SiteBanner, locale: Locale) {
  return (locale === "en" ? banner.textEn : banner.textVi).trim();
}

// Hiện khi có banner, chưa bị đóng ở trình duyệt này và đang trong khung giờ (bản cache có thể đã quá hạn vài phút).
// now null (lần vẽ trên server): bỏ qua khung giờ, API đã lọc lúc trả.
export function isBannerVisible(banner: SiteBanner | null | undefined, dismissedId: string | null, now: number | null = Date.now()): banner is SiteBanner {
  if (!banner || String(banner.id) === dismissedId) return false;
  if (now !== null && banner.startsAt && Date.parse(banner.startsAt) > now) return false;
  if (now !== null && banner.endsAt && Date.parse(banner.endsAt) <= now) return false;
  return Boolean(banner.textVi?.trim() || banner.textEn?.trim());
}

// Đọc câu trả lời của API một cách phòng thủ: sai dạng thì coi như không có banner.
export function parseBanner(value: unknown): SiteBanner | null {
  if (!value || typeof value !== "object") return null;
  const b = value as Record<string, unknown>;
  if (typeof b.id !== "number" || typeof b.textVi !== "string" || typeof b.textEn !== "string") return null;
  const str = (key: string) => (typeof b[key] === "string" ? (b[key] as string) : null);
  return { id: b.id, textVi: b.textVi, textEn: b.textEn, link: str("link"), startsAt: str("startsAt"), endsAt: str("endsAt") };
}

// Mã ưu đãi của banner: lấy từ ?voucher= trong link (admin đã nhập sẵn), không đoán từ câu chữ. 4–16 ký tự A–Z, 0–9.
export function voucherCode(link: string | null | undefined): string | null {
  if (!isSafeLink(link)) return null;
  let value: string | null;
  try {
    value = new URL(link, "https://steelreed.invalid").searchParams.get("voucher");
  } catch {
    return null;
  }
  return value && /^[A-Z0-9]{4,16}$/.test(value) ? value : null;
}

// Tách câu quanh mã (đứng riêng một từ, đúng chữ hoa) để dựng mã thành chip ngay trong câu. Không có thì null.
export function splitOnCode(message: string, code: string | null): [string, string] | null {
  if (!code) return null;
  const match = new RegExp(`(^|[^A-Za-z0-9])${code}(?![A-Za-z0-9])`).exec(message);
  if (!match) return null;
  const start = match.index + match[1].length;
  return [message.slice(0, start), message.slice(start + code.length)];
}

const DAY = 86_400_000;
// Đếm ngược khi còn ≤ 7 ngày: "còn 6 ngày"; ngày cuối "còn 12:34:56". Còn xa, đã hết, hay không có ngày kết thúc: null.
export function formatCountdown(endsAt: string | null | undefined, now: number, locale: Locale): string | null {
  if (!endsAt) return null;
  const left = Date.parse(endsAt) - now;
  if (!Number.isFinite(left) || left <= 0 || left > 7 * DAY) return null;
  if (left >= DAY) {
    const days = Math.floor(left / DAY);
    return locale === "en" ? `${days} ${days === 1 ? "day" : "days"} left` : `còn ${days} ngày`;
  }
  const seconds = Math.floor(left / 1000);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return locale === "en" ? `${clock} left` : `còn ${clock}`;
}
