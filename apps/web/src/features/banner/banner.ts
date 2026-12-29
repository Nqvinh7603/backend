// Banner trên đầu trang (phần thuần): dạng dữ liệu của GET /api/banners, chọn banner theo đối tượng người xem, link an toàn,
// khi nào hiện, khoá nhớ đã đóng.
import type { Locale } from "@/lib/i18n";

// Đối tượng của banner (chép từ BannerAudience.java): mỗi người xem thuộc đúng một nhóm. Pro trọn đời tính theo gói của nó,
// Pro hết hạn là FREE. Mỗi lúc mỗi đối tượng có tối đa một banner đang hiện (API chặn khi lưu).
export const BANNER_AUDIENCES = ["GUEST", "FREE", "PRO", "MAX"] as const;
export type BannerAudience = (typeof BANNER_AUDIENCES)[number];

export type SiteBanner = { id: number; textVi: string; textEn: string; link?: string | null; startsAt?: string | null; endsAt?: string | null; audiences?: BannerAudience[] };

// Tag cache của bản đọc trên server; admin lưu banner thì làm mới tag này.
export const BANNER_TAG = "site-banner";
// localStorage: id banner người xem đã đóng (mỗi trình duyệt). Banner mới (id khác) hiện lại.
export const BANNER_DISMISS_KEY = "sr-banner-dismissed";
// localStorage: đối tượng người xem ở lần /api/me gần nhất, để lần vẽ đầu đã đúng banner (không xô trang khi /api/me trả về).
export const BANNER_AUDIENCE_KEY = "sr-banner-audience";

// Chạy trong <head> trước khi vẽ: đặt html[data-banner-audience] (theo lần trước, chưa có thì GUEST) và
// html[data-banner-dismissed] (id đã đóng). CSS (globals.css + bannerDismissCss) chỉ hiện banner khớp, nên trang cache chung
// vẫn chứa sẵn mọi banner trong HTML mà không có dải nào chen vào sau khi trang chạy (CLS).
export const BANNER_HEAD_SCRIPT = `try{var d=document.documentElement.dataset,a=localStorage.getItem("${BANNER_AUDIENCE_KEY}"),x=localStorage.getItem("${BANNER_DISMISS_KEY}");d.bannerAudience=/^(GUEST|FREE|PRO|MAX)$/.test(a)?a:"GUEST";if(x)d.bannerDismissed=x}catch(e){}`;

// Luật ẩn banner đã đóng ngay lần vẽ đầu (CSS không so được giá trị thuộc tính, nên mỗi id một luật). id là số: không cần thoát.
export function bannerDismissCss(banners: readonly SiteBanner[]) {
  return banners.map((b) => `html[data-banner-dismissed="${Math.trunc(b.id)}"] [data-banner-id="${Math.trunc(b.id)}"]{display:none!important}`).join("");
}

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

export function isBannerAudience(value: unknown): value is BannerAudience {
  return typeof value === "string" && (BANNER_AUDIENCES as readonly string[]).includes(value);
}

// Đọc câu trả lời của API một cách phòng thủ: sai dạng thì coi như không có banner. Không có audiences (API cũ): mọi người.
export function parseBanner(value: unknown): SiteBanner | null {
  if (!value || typeof value !== "object") return null;
  const b = value as Record<string, unknown>;
  if (typeof b.id !== "number" || typeof b.textVi !== "string" || typeof b.textEn !== "string") return null;
  const str = (key: string) => (typeof b[key] === "string" ? (b[key] as string) : null);
  const listed = Array.isArray(b.audiences) ? BANNER_AUDIENCES.filter((a) => (b.audiences as unknown[]).includes(a)) : [];
  return { id: b.id, textVi: b.textVi, textEn: b.textEn, link: str("link"), startsAt: str("startsAt"), endsAt: str("endsAt"), audiences: listed.length > 0 ? listed : [...BANNER_AUDIENCES] };
}

// Thân của GET /api/banners: { banners: [...] }, bỏ mục sai dạng.
export function parseBanners(value: unknown): SiteBanner[] {
  const list = value && typeof value === "object" ? (value as { banners?: unknown }).banners : null;
  return Array.isArray(list) ? list.map(parseBanner).filter((b): b is SiteBanner => b !== null) : [];
}

// Người xem → đối tượng, từ /api/me (tier + max) đã áp "xem với vai trò" (viewAsUser): chưa đăng nhập GUEST, Max MAX,
// Pro còn hạn PRO, còn lại FREE. Quản trị không xem với vai trò: API trả max = true (thấy mọi thứ), nên là MAX.
export function bannerAudienceOf(user: { tier?: string; max?: boolean } | null): BannerAudience {
  if (!user) return "GUEST";
  if (user.max) return "MAX";
  return user.tier === "PRO" ? "PRO" : "FREE";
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
// Đếm ngược khi còn ≤ 7 ngày: "còn 6 ngày"; ba ngày cuối đếm từng giây: "còn 2 ngày 04:12:09", "còn 12:34:56". Còn xa, đã hết, hay không có ngày kết thúc: null.
export function formatCountdown(endsAt: string | null | undefined, now: number, locale: Locale): string | null {
  if (!endsAt) return null;
  const left = Date.parse(endsAt) - now;
  if (!Number.isFinite(left) || left <= 0 || left > 7 * DAY) return null;
  const days = Math.floor(left / DAY);
  if (left >= 3 * DAY) {
    return locale === "en" ? `${days} ${days === 1 ? "day" : "days"} left` : `còn ${days} ngày`;
  }
  const seconds = Math.floor((left % DAY) / 1000);
  const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");
  if (days > 0) return locale === "en" ? `${days}d ${clock} left` : `còn ${days} ngày ${clock}`;
  return locale === "en" ? `${clock} left` : `còn ${clock}`;
}

type TimeWindow = { startsAt?: string | null; endsAt?: string | null };
// Hai khoảng [bắt đầu, kết thúc) có chồng nhau không; đầu mở là kéo dài mãi. Chạm nhau (một cái hết đúng lúc cái kia bắt đầu) không tính.
export function windowsOverlap(a: TimeWindow, b: TimeWindow) {
  const time = (iso?: string | null) => (iso ? Date.parse(iso) : null);
  const [aStart, aEnd, bStart, bEnd] = [time(a.startsAt), time(a.endsAt), time(b.startsAt), time(b.endsAt)];
  return (aEnd === null || bStart === null || bStart < aEnd) && (bEnd === null || aStart === null || aStart < bEnd);
}

// Kiểm trước khi lưu ở màn quản trị (API vẫn chặn lại): banner đang bật khác trùng đối tượng trong khoảng thời gian chồng nhau.
export function findAudienceConflict<T extends TimeWindow & { id: number; active: boolean; audiences?: BannerAudience[] }>(banners: readonly T[], draft: TimeWindow & { id?: number; audiences: readonly BannerAudience[] }): { banner: T; audience: BannerAudience } | null {
  for (const other of banners) {
    if (!other.active || other.id === draft.id || !windowsOverlap(other, draft)) continue;
    const audience = draft.audiences.find((a) => (other.audiences ?? BANNER_AUDIENCES).includes(a));
    if (audience) return { banner: other, audience };
  }
  return null;
}
