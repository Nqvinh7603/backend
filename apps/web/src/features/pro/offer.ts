// Ưu đãi Pro đang chạy (phần thuần): dạng dữ liệu của GET /api/pro/offer, khi nào hiện thẻ ở Hôm nay, câu chữ.
// Server đọc ưu đãi từ chỗ site đang quảng cáo (mã trong link banner, không thì ưu đãi ra mắt pro_promo), không viết cứng mã.
import type { Locale } from "@/lib/i18n";
import { formatVnd } from "./types";

export type LaunchOffer = {
  key: string;
  code?: string | null;
  planCode: string;
  months: number;
  // > 0: gói theo ngày (months khi đó là 0). API cũ không có.
  days?: number;
  lifetime?: boolean;
  priceVnd: number;
  regularVnd: number;
  endsAt?: string | null;
  daysLeft?: number | null;
  // Server đã xét: người này từng dùng thử Pro hoặc gặp khung khoá, chưa có Pro, chưa đóng thẻ của ưu đãi này.
  card: boolean;
  // Ưu đãi riêng khi Pro dùng thử hết hạn (khoá expiry:...): REMINDER khi Pro còn chạy tới proEndsAt, OFFER trong 48 giờ sau.
  // null = ưu đãi chung của site (API cũ cũng vậy).
  stage?: "REMINDER" | "OFFER" | null;
  proEndsAt?: string | null;
};

// Đọc câu trả lời của API một cách phòng thủ: sai dạng (hoặc 204, không thân) thì coi như không có ưu đãi.
export function parseOffer(value: unknown): LaunchOffer | null {
  if (!value || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  if (typeof o.key !== "string" || typeof o.planCode !== "string" || typeof o.priceVnd !== "number" || typeof o.regularVnd !== "number" || typeof o.months !== "number") return null;
  return {
    key: o.key,
    code: typeof o.code === "string" ? o.code : null,
    planCode: o.planCode,
    months: o.months,
    days: typeof o.days === "number" ? o.days : 0,
    lifetime: o.lifetime === true,
    priceVnd: o.priceVnd,
    regularVnd: o.regularVnd,
    endsAt: typeof o.endsAt === "string" ? o.endsAt : null,
    daysLeft: typeof o.daysLeft === "number" ? o.daysLeft : null,
    card: o.card === true,
    stage: o.stage === "REMINDER" || o.stage === "OFFER" ? o.stage : null,
    proEndsAt: typeof o.proEndsAt === "string" ? o.proEndsAt : null,
  };
}

// Thẻ ở Hôm nay: server cho phép, chưa đóng trong phiên này, còn hạn (bản đã tải có thể quá giờ hết hạn), và thật sự rẻ hơn.
export function isOfferCardVisible(offer: LaunchOffer | null, dismissedKey: string | null, now = Date.now()): offer is LaunchOffer {
  if (!offer || !offer.card || offer.key === dismissedKey) return false;
  if (offer.endsAt && Date.parse(offer.endsAt) <= now) return false;
  return offer.priceVnd < offer.regularVnd;
}

const copy = {
  vi: {
    plan: (offer: LaunchOffer) => (offer.lifetime ? "Pro trọn đời" : (offer.days ?? 0) > 0 ? `${offer.days} ngày Pro` : `${offer.months} tháng Pro`),
    days: (days: number) => `còn ${days} ngày`,
    title: (price: string, plan: string, days: string | null) => `Ưu đãi ${price} / ${plan}${days ? ` ${days}` : ""}`,
    body: "Giữ tiến độ bạn đã học: mở toàn bộ đáp án chuyên sâu, ôn và chạy code không giới hạn lượt.",
    code: (code: string, regular: string) => `Mã ${code}, giá thường ${regular}.`,
    regular: (regular: string) => `Giá thường ${regular}.`,
    see: "Xem gói",
    dismiss: "Ẩn ưu đãi này",
    lockLine: (price: string, plan: string, days: number) => `${price} / ${plan}, còn ${days} ngày`,
  },
  en: {
    plan: (offer: LaunchOffer) => (offer.lifetime ? "lifetime Pro" : (offer.days ?? 0) > 0 ? `${offer.days} days of Pro` : `${offer.months} months of Pro`),
    days: (days: number) => (days === 1 ? "last day" : `${days} days left`),
    title: (price: string, plan: string, days: string | null) => `${price} for ${plan}${days ? `, ${days}` : ""}`,
    body: "Keep the progress you have made: every in-depth answer, unlimited review and code runs.",
    code: (code: string, regular: string) => `Code ${code}, regular price ${regular}.`,
    regular: (regular: string) => `Regular price ${regular}.`,
    see: "See plans",
    dismiss: "Hide this offer",
    lockLine: (price: string, plan: string, days: number) => `${price} for ${plan}, ${days === 1 ? "last day" : `${days} days left`}`,
  },
};

export function offerStrings(locale: Locale) {
  return copy[locale];
}

// Câu của thẻ: "Ưu đãi 39.000đ / 3 tháng Pro còn 6 ngày" + "Mã RAMAT, giá thường 79.000đ."
export function offerCopy(locale: Locale, offer: LaunchOffer) {
  const text = copy[locale];
  const days = offer.daysLeft != null && offer.daysLeft > 0 ? text.days(offer.daysLeft) : null;
  return {
    title: text.title(formatVnd(offer.priceVnd), text.plan(offer), days),
    body: text.body,
    detail: offer.code ? text.code(offer.code, formatVnd(offer.regularVnd)) : text.regular(formatVnd(offer.regularVnd)),
  };
}

// Dòng dưới giá ở khung khoá Pro: chỉ khi ưu đãi có hạn (biết số ngày còn lại).
export function offerLockLine(locale: Locale, offer: LaunchOffer | null): string | null {
  if (!offer || offer.stage === "REMINDER" || offer.daysLeft == null || offer.daysLeft <= 0 || offer.priceVnd >= offer.regularVnd) return null;
  return copy[locale].lockLine(formatVnd(offer.priceVnd), copy[locale].plan(offer), offer.daysLeft);
}
