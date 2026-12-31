// Mã giảm giá ở /me/pro (phần thuần): chuẩn hoá mã, đọc báo giá của API (GET /api/pro/vouchers/{code}), giá hiển thị
// của từng gói và câu "đã áp dụng gì". Server mới là nơi quyết giá: ở đây chỉ hiển thị đúng con số API trả.
import { effectivePrice, type ProOrder, type ProPlan } from "./types";

export const VOUCHER_PATTERN = /^[A-Z0-9]{4,16}$/;
export const VOUCHER_ERRORS = ["voucher_invalid", "voucher_expired", "voucher_used_up", "voucher_plan"] as const;
export type VoucherError = (typeof VOUCHER_ERRORS)[number];

// lifetime: gói Max với giá -20% cho người có Pro trọn đời (API chọn cái thấp nhất, không cộng dồn).
export type Applied = "voucher" | "promo" | "lifetime" | "offer" | "none";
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

// Mã gửi kèm khi tạo đơn: chỉ gửi khi mã áp được cho gói đó. Mã điền sẵn (NOEL69K) chỉ áp cho Pro 3 tháng; gửi nó cùng gói
// khác thì API từ chối và người mua không có QR (lỗi 14–23/12/2026). Không gửi mã thì server tự áp giá tốt nhất của gói.
export function voucherForPlan(quote: VoucherQuote | null | undefined, plan: string): string | undefined {
  if (!quote) return undefined;
  return quote.plans.find((item) => item.plan === plan)?.error ? undefined : quote.code;
}

// Giá hiển thị của một gói: có báo giá mã thì lấy đúng số của API (thấp hơn giữa giá ưu đãi và giá theo mã),
// không thì giá đang áp như trước (ưu đãi ra mắt nếu còn).
export function planPrice(plan: ProPlan, quote?: VoucherQuote | null, now?: number): PlanPrice {
  const base = effectivePrice(plan, now);
  const line = quote?.plans.find((item) => item.plan === plan.code);
  if (!line) return { ...base, applied: base.isPromo ? "promo" : "none", error: null };
  // Gói Max: ưu đãi ra mắt tự áp (không cần mã) có thể rẻ hơn mã vừa nhập; đơn thật lấy giá thấp hơn, ở đây cũng vậy.
  const max = plan.maxDiscount?.priceVnd;
  if (max != null && max < line.finalVnd) return { price: max, regular: line.regularVnd, applied: "none", isPromo: false, remaining: 0, error: line.error };
  return { price: line.finalVnd, regular: line.regularVnd, applied: line.applied, isPromo: line.applied === "promo", remaining: base.remaining, error: line.error };
}

// Mã trong ô có dùng cho gói đang chọn không. null: có dùng, câu "đã tính mã" là đúng. Không dùng (mã điền sẵn NOEL69K chỉ cho Pro 3
// tháng, khách đang xem Max 1 tháng 49.000đ): các gói dùng được mã, và gói đang chọn có đang giảm sẵn không. Combo không có trong báo giá
// vì không bao giờ nhận mã.
export type CodeElsewhere = { plans: string[]; isDiscounted: boolean };

export function codeElsewhere(quote: VoucherQuote | null | undefined, plan: string | null | undefined): CodeElsewhere | null {
  if (!quote || !plan) return null;
  const line = quote.plans.find((item) => item.plan === plan);
  if (line && !line.error) return null;
  return { plans: quote.plans.filter((item) => !item.error).map((item) => item.plan), isDiscounted: Boolean(line && line.finalVnd < line.regularVnd) };
}

// Phần trăm giảm so với giá thường, làm tròn: 79.000 → 63.000 là 20.
export function percentOff(price: number, regular: number) {
  return regular > 0 && price < regular ? Math.round(((regular - price) / regular) * 100) : 0;
}

export type OrderNote = { kind: "voucher"; code: string; percent: number } | { kind: "promoBetter"; code: string } | { kind: "promo" } | { kind: "lifetime"; percent: number } | null;

// Câu dưới số tiền của đơn: mã nào đã áp, hay giá ưu đãi tốt hơn mã người dùng nhập. API cũ không có các trường này: null.
export function orderNote(order: Pick<ProOrder, "amountVnd" | "regularPriceVnd" | "promo" | "voucherCode" | "discount">, requested?: string | null): OrderNote {
  const regular = order.regularPriceVnd ?? order.amountVnd;
  if (order.discount === "voucher" && order.voucherCode) return { kind: "voucher", code: order.voucherCode, percent: percentOff(order.amountVnd, regular) };
  if ((order.discount === "promo" || order.promo) && requested) return { kind: "promoBetter", code: requested };
  if (order.discount === "promo" || order.promo) return { kind: "promo" };
  if (order.discount === "lifetime") return { kind: "lifetime", percent: percentOff(order.amountVnd, regular) };
  return null;
}

// Mã tự áp ở trang thanh toán khi link không mang ?voucher= (chủ dự án duyệt 10/12/2026), cùng mã với
// PaymentService.AUTO_VOUCHERS ở API. Hết hạn thì trả null; API vẫn là bên quyết giá. RAMAT (39k) hết 12/12; từ 14/12
// là PRO59K: Pro 3 tháng 59.000đ (giảm 50.000đ từ 109.000đ) tới hết 23:59 20/12, chủ dự án duyệt 14/12/2026; rồi NOEL69K:
// Pro 3 tháng 69.000đ từ 00:00 21/12 tới hết 23:59 27/12 (chủ dự án 16/12/2026: lấp khoảng trước ưu đãi cuối năm).
// NAMMOI2027: giảm 20% Pro 3 tháng và mọi gói Max từ 00:00 01/01 tới hết 23:59 10/01/2027 (chủ dự án duyệt 31/12/2026).
export const AUTO_VOUCHERS = [
  { code: "PRO59K", startsAt: "2026-12-13T17:00:00Z", endsAt: "2026-12-20T17:00:00Z" },
  { code: "NOEL69K", startsAt: "2026-12-20T17:00:00Z", endsAt: "2026-12-27T17:00:00Z" },
  { code: "NAMMOI2027", startsAt: "2026-12-31T17:00:00Z", endsAt: "2027-01-10T17:00:00Z" },
] as const;

export function autoVoucher(now = Date.now()): string | null {
  return AUTO_VOUCHERS.find((item) => now >= Date.parse(item.startsAt) && now < Date.parse(item.endsAt))?.code ?? null;
}

// "Mã không áp dụng cho gói này" chỉ nói với người tự nhập mã. Mã trang điền sẵn thì họ đâu có nhập; gói đó vẫn bán bình thường.
export function showsCodeError(quote: VoucherQuote | null | undefined, error: VoucherError | null, now = Date.now()): boolean {
  return Boolean(error) && quote?.code !== autoVoucher(now);
}
