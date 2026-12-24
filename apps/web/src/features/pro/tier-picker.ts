// Ô chọn gói ở /me/pro (09/12/2026): một công tắc "Pro | Max · Thực chiến" trên một lưới gói. Phần thuần để test:
// có những tầng nào, và đổi tầng thì chọn gói nào cho hợp lý (gói đã chọn trước ở tầng đó, gói cùng độ dài, gói 3 tháng).
import { isDayPlan, isLifetime, isMaxPlan, type PlanTier, type ProPlan } from "./types";

export const tierOf = (plan: Pick<ProPlan, "tier">): PlanTier => (isMaxPlan(plan) ? "MAX" : "PRO");

export const plansOfTier = (plans: ProPlan[], tier: PlanTier) => plans.filter((plan) => tierOf(plan) === tier);

// Max không bán (công tắc tắt, không phải nhân sự): API không trả gói Max, nên chỉ còn tầng Pro và không có công tắc.
export function pickerTiers(plans: ProPlan[]): PlanTier[] {
  return plans.some(isMaxPlan) ? ["PRO", "MAX"] : ["PRO"];
}

// Gói đang giảm sâu nhất (theo phần trăm); không gói nào giảm thì undefined. Bằng nhau: giữ gói đứng trước.
export function bestDeal<T extends ProPlan>(pool: T[], percentOff?: (plan: T) => number): T | undefined {
  if (!percentOff) return undefined;
  let best: T | undefined;
  let bestOff = 0;
  for (const plan of pool) {
    const off = percentOff(plan);
    if (off > bestOff) [best, bestOff] = [plan, off];
  }
  return best;
}

const sameLength = (a: ProPlan, b: ProPlan) => (isLifetime(a) || isLifetime(b) ? isLifetime(a) && isLifetime(b) : isDayPlan(a) || isDayPlan(b) ? a.days === b.days : a.months === b.months);

// Gói chọn khi bấm sang tầng khác: gói đã chọn lần trước ở tầng đó, rồi gói đang chọn (nếu đã ở tầng đó), rồi gói đang
// giảm giá sâu nhất của tầng, rồi gói cùng độ dài (Pro 3 tháng → Max 3 tháng), rồi gói 3 tháng ("Phổ biến nhất" của Pro),
// cuối cùng là gói đầu tiên của tầng.
// percentOff (24/12/2026): 10 ngày, 16 người bấm sang Max đều rơi vào Max 3 tháng 249.000đ và không ai trả, trong khi
// Max 1 tháng đang giảm còn 49.000đ nằm ngay bên cạnh. Có gói đang giảm thì cho thấy gói đó trước.
export function planForTier(plans: ProPlan[], tier: PlanTier, current: string | null | undefined, remembered?: string | null, percentOff?: (plan: ProPlan) => number): string | null {
  const pool = plansOfTier(plans, tier);
  if (!pool.length) return null;
  const byCode = (code: string | null | undefined) => (code ? pool.find((plan) => plan.code === code) : undefined);
  const currentPlan = current ? plans.find((plan) => plan.code === current) : undefined;
  const match =
    byCode(remembered) ??
    byCode(current) ??
    bestDeal(pool, percentOff) ??
    (currentPlan && pool.find((plan) => sameLength(plan, currentPlan))) ??
    pool.find((plan) => !isLifetime(plan) && !isDayPlan(plan) && plan.months === 3) ??
    pool[0];
  return match.code;
}
