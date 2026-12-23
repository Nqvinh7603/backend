import type { Locale } from "@/lib/i18n";
import { hasActivePro } from "./checkout-flow";
import { formatVnd, type ProOrder, type ProPlan, type ProStatus } from "./types";
import { planPrice, type VoucherQuote } from "./voucher";

// Gợi ý gói rẻ hơn ở bước QR (20/12/2026): từ 13/12 mọi đơn đã trả là Pro 3 tháng 59k, còn cả 5 đơn từ 99k (NB_ALL, combo,
// Max) đều bỏ. Người đang thấy QR của đơn từ 99k mà định rời trang (hỏi vì sao) hoặc chọn "Đắt" thì thấy một dòng: Pro 3 tháng
// với giá đang bán (gồm ưu đãi / mã đang áp, không viết cứng), kèm Pro 7 ngày làm lựa chọn phụ. Bấm là đổi đơn như chọn gói
// (API huỷ đơn cũ với lý do replaced). Phần thuần: không gọi mạng, now là tham số.

// Từ giá này trở lên mới gợi ý gói rẻ hơn.
export const FALLBACK_MIN_VND = 99_000;
// Gói gợi ý theo thứ tự ưu tiên (gói đầu có bán thì dùng), và gói phụ.
export const FALLBACK_PLANS = ["PRO_3M", "PRO_1M"] as const;
export const FALLBACK_SECONDARY = "PRO_7D";

export type FallbackOption = { code: string; name: string; priceVnd: number };
export type Fallback = { primary: FallbackOption; secondary: FallbackOption | null };

type Input = {
  order: Pick<ProOrder, "plan" | "amountVnd" | "status" | "tier"> | null | undefined;
  plans: ProPlan[];
  entitlement?: ProStatus["entitlement"];
  lifetime?: boolean;
  bypass?: boolean;
  quote?: VoucherQuote | null;
  now?: number;
};

function option(plans: ProPlan[], code: string, quote: VoucherQuote | null | undefined, now: number | undefined, below: number, exclude: string): FallbackOption | null {
  const plan = plans.find((item) => item.code === code && item.tier !== "MAX");
  if (!plan || plan.code === exclude) return null;
  const { price } = planPrice(plan, quote, now);
  return price < below ? { code: plan.code, name: plan.name, priceVnd: price } : null;
}

// null khi không gợi ý: chưa có đơn chờ trả, đơn dưới 99k, đang có Pro (còn hạn hay trọn đời), tài khoản quản trị, hoặc
// không gói Pro nào rẻ hơn đơn đang mở. Pro 3 tháng không bán thì thử Pro 1 tháng; gói phụ (7 ngày) chỉ đi kèm gói chính.
export function cheaperFallback({ order, plans, entitlement, lifetime, bypass, quote, now }: Input): Fallback | null {
  if (!order || order.status !== "PENDING" || order.amountVnd < FALLBACK_MIN_VND) return null;
  // Khoá học không có bản rẻ hơn: Pro là món khác.
  if (order.tier === "COURSE") return null;
  if (bypass || lifetime === true || hasActivePro(entitlement, now)) return null;
  const primary = FALLBACK_PLANS.map((code) => option(plans, code, quote, now, order.amountVnd, order.plan)).find(Boolean) ?? null;
  if (!primary) return null;
  return { primary, secondary: option(plans, FALLBACK_SECONDARY, quote, now, primary.priceVnd, order.plan) };
}

const copy = {
  vi: {
    title: (name: string, price: string) => `Cần gói nhẹ hơn? ${name} đang ${price}.`,
    body: "Đổi gói thì mã QR cập nhật ngay, đơn hiện tại tự huỷ.",
    action: (name: string) => `Đổi sang ${name}`,
    secondary: (name: string, price: string) => `Hoặc ${name}, ${price}`,
  },
  en: {
    title: (name: string, price: string) => `Want something lighter? ${name} is ${price}.`,
    body: "Switching updates the QR right away and cancels this order.",
    action: (name: string) => `Switch to ${name}`,
    secondary: (name: string, price: string) => `Or ${name}, ${price}`,
  },
};

export function fallbackCopy(locale: Locale, fallback: Fallback) {
  const text = copy[locale];
  return {
    title: text.title(fallback.primary.name, formatVnd(fallback.primary.priceVnd)),
    body: text.body,
    action: text.action(fallback.primary.name),
    secondary: fallback.secondary ? text.secondary(fallback.secondary.name, formatVnd(fallback.secondary.priceVnd)) : null,
  };
}
