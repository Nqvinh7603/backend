// Ưu đãi khi Pro dùng thử hết hạn (chủ dự án duyệt 13/12/2026), phần thuần: câu chữ của nhắc trước 2 ngày và của ưu đãi
// 48 giờ. Giá, gói, giờ hết do API gửi (ExpiryOffer ở API); server mới là nơi chốt giá khi tạo đơn.
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { formatThousands, formatVnd } from "./types";

export type ExpiryNote = { stage: "REMINDER" | "OFFER"; proEndsAt: string; offerEndsAt: string; priceVnd: number; regularVnd?: number | null; months: number };

const copy = {
  vi: {
    plan: (months: number) => `Pro ${months} tháng`,
    offer: (plan: string, price: string) => `Ưu đãi riêng cho bạn: ${plan} ${price}, còn`,
    offerBody: (price: string, regular: string | null) => `Một lần, chỉ dành cho bạn: ${price}${regular ? ` thay vì ${regular}` : ""}. Giá tự áp ở bước thanh toán, không cần mã.`,
    reminder: (date: string, plan: string, price: string) => `Pro dùng thử hết hạn ngày ${date}, sau đó bạn có 48 giờ để giữ ${plan} giá ${price}.`,
    pick: (plan: string) => `Chọn ${plan}`,
    see: "Xem ưu đãi",
  },
  en: {
    plan: (months: number) => `Pro ${months} months`,
    offer: (plan: string, price: string) => `Your own offer: ${plan} for ${price}, ends in`,
    offerBody: (price: string, regular: string | null) => `Once, just for you: ${price}${regular ? ` instead of ${regular}` : ""}. Applied at checkout, no code needed.`,
    reminder: (date: string, plan: string, price: string) => `Your Pro trial ends on ${date}; after that you have 48 hours to keep ${plan} for ${price}.`,
    pick: (plan: string) => `Choose ${plan}`,
    see: "See the offer",
  },
};

export function expiryStrings(locale: Locale) {
  return copy[locale];
}

// "Pro dùng thử hết hạn ngày 15/12": ngày Việt Nam của giây cuối còn Pro (hết lúc 00:00 thì là ngày hôm trước).
export function expiryDate(locale: Locale, proEndsAt: string) {
  const at = Date.parse(proEndsAt) - 1;
  // vi-VN chỉ có ngày + tháng thì ICU viết "15-12": ghép tay thành "15/12" (en: "Dec 15").
  if (locale === "en") return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "numeric", month: "short" }).format(new Date(at));
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" }).formatToParts(new Date(at));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}`;
}

export function expiryCopy(locale: Locale, note: ExpiryNote) {
  const text = copy[locale];
  const plan = text.plan(note.months);
  const short = formatThousands(note.priceVnd);
  return {
    plan,
    offer: text.offer(plan, short),
    offerBody: text.offerBody(formatVnd(note.priceVnd), note.regularVnd ? formatVnd(note.regularVnd) : null),
    reminder: text.reminder(expiryDate(locale, note.proEndsAt), plan, short),
  };
}
