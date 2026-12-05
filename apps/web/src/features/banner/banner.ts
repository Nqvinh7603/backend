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
