// Giá mà server tự áp khi tạo đơn, không cần nhập mã (GET /api/pro/plans → deals; API: PaymentService.AUTO_VOUCHERS). API chỉ
// gửi mã công khai của chính site và không gửi tên mã, nên trang giá không thể lộ mã riêng. Hàm thuần, now luôn là tham số.
import type { ProPlan } from "./types";

// code: ưu đãi phải mang mã (banner, features/pro/banner-offer.ts); không có là giá server tự áp.
export type AutoDeal = { planCode: string; priceVnd: number; endsAt: string | null; code?: string };
export type DealPlan = ProPlan & { deal?: AutoDeal };

// API cũ không có deals, hay phần tử sai dạng: bỏ qua.
export function parseDeals(value: unknown): AutoDeal[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: Partial<AutoDeal> | null) => (item && typeof item.planCode === "string" && typeof item.priceVnd === "number" ? [{ planCode: item.planCode, priceVnd: item.priceVnd, endsAt: typeof item.endsAt === "string" ? item.endsAt : null }] : []));
}

export function runningDeals(deals: AutoDeal[], now: number) {
  return deals.filter((deal) => !deal.endsAt || Date.parse(deal.endsAt) > now);
}

// Gói có giá tự áp thấp hơn giá đang bán: coi như một ưu đãi có giờ kết thúc, để mọi phép tính giá sẵn có (effectivePrice,
// giá mỗi tháng) ra đúng số người mua trả. Ưu đãi đang rẻ hơn thì giữ nguyên, không cộng dồn (server cũng vậy).
export function withDeals(plans: ProPlan[], deals: AutoDeal[]): DealPlan[] {
  return plans.map((plan) => {
    const deal = deals.filter((item) => item.planCode === plan.code).sort((a, b) => a.priceVnd - b.priceVnd)[0];
    const promo = plan.promo && plan.promo.remaining > 0 ? plan.promo.priceVnd : plan.priceVnd;
    if (!deal || deal.priceVnd >= Math.min(promo, plan.priceVnd)) return plan;
    return { ...plan, deal, promo: { priceVnd: deal.priceVnd, remaining: 1, until: deal.endsAt, limited: false } };
  });
}
