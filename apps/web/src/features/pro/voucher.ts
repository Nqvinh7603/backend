// Mã giảm giá ở /me/pro (phần thuần): chuẩn hoá mã, đọc báo giá của API (GET /api/pro/vouchers/{code}), giá hiển thị
// của từng gói và câu "đã áp dụng gì". Server mới là nơi quyết giá: ở đây chỉ hiển thị đúng con số API trả.
import { effectivePrice, type ProOrder, type ProPlan } from "./types";

export const VOUCHER_PATTERN = /^[A-Z0-9]{4,16}$/;
export const VOUCHER_ERRORS = ["voucher_invalid", "voucher_expired", "voucher_used_up", "voucher_plan"] as const;
export type VoucherError = (typeof VOUCHER_ERRORS)[number];

export type Applied = "voucher" | "promo" | "none";
export type VoucherPlanQuote = { plan: string; regularVnd: number; promoVnd: number | null; voucherVnd: number | null; finalVnd: number; applied: Applied; error: VoucherError | null };
export type VoucherQuote = { code: string; plans: VoucherPlanQuote[] };

// " tet20 " → "TET20"; null khi không đúng dạng (khỏi hỏi API).
export function normalizeVoucher(raw: string | null | undefined): string | null {
  const code = (raw ?? "").replace(/\s+/g, "").toUpperCase();
  return VOUCHER_PATTERN.test(code) ? code : null;
}

export function isVoucherError(code: string | undefined): code is VoucherError {
  return (VOUCHER_ERRORS as readonly string[]).includes(code ?? "");
}

// Câu lỗi khi kiểm mã: bốn lỗi của mã, "rate_limited" (429: quá 10 lần thử trong 10 phút), còn lại coi là mã không hợp lệ.
export function voucherCheckError(code: string | undefined): VoucherError | "rate_limited" {
  if (code === "rate_limited") return "rate_limited";
  return isVoucherError(code) ? code : "voucher_invalid";
}

export type PlanPrice = { price: number; regular: number; applied: Applied; isPromo: boolean; remaining: number; error: VoucherError | null };

// Giá hiển thị của một gói: có báo giá mã thì lấy đúng số của API (thấp hơn giữa giá ưu đãi và giá theo mã),
// không thì giá đang áp như trước (ưu đãi ra mắt nếu còn).
export function planPrice(plan: ProPlan, quote?: VoucherQuote | null, now = Date.now()): PlanPrice {
  const base = effectivePrice(plan, now);
  const line = quote?.plans.find((item) => item.plan === plan.code);
  if (!line) return { ...base, applied: base.isPromo ? "promo" : "none", error: null };
  return { price: line.finalVnd, regular: line.regularVnd, applied: line.applied, isPromo: line.applied === "promo", remaining: base.remaining, error: line.error };
}

// Phần trăm giảm so với giá thường, làm tròn: 79.000 → 63.000 là 20.
export function percentOff(price: number, regular: number) {
  return regular > 0 && price < regular ? Math.round(((regular - price) / regular) * 100) : 0;
}

export type OrderNote = { kind: "voucher"; code: string; percent: number } | { kind: "promoBetter"; code: string } | { kind: "promo" } | null;

// Câu dưới số tiền của đơn: mã nào đã áp, hay giá ưu đãi tốt hơn mã người dùng nhập. API cũ không có các trường này: null.
export function orderNote(order: Pick<ProOrder, "amountVnd" | "regularPriceVnd" | "promo" | "voucherCode" | "discount">, requested?: string | null): OrderNote {
  const regular = order.regularPriceVnd ?? order.amountVnd;
  if (order.discount === "voucher" && order.voucherCode) return { kind: "voucher", code: order.voucherCode, percent: percentOff(order.amountVnd, regular) };
  if ((order.discount === "promo" || order.promo) && requested) return { kind: "promoBetter", code: requested };
  if (order.discount === "promo" || order.promo) return { kind: "promo" };
  return null;
}
