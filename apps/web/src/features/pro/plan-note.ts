// Dòng ghi chú dưới giá từng gói ở /pro và trang thanh toán (chủ dự án 08/12/2026, áp từ 13/12/2026).
// Phần thuần: tính từ giá đang hiện (sau ưu đãi / mã giảm giá), nên trước 13/12 giá ra mắt cũng ra đúng số mỗi tháng.
import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";
import { formatVnd, isDayPlan, isLifetime, type ProPlan } from "./types";

// Gói gắn nhãn "Phổ biến nhất", và gói dài nhất kèm câu so với ly trà sữa.
export const POPULAR_PLAN = "PRO_3M";
export const YEARLY_PLAN = "PRO_12M";

// Giá trung bình mỗi tháng, làm tròn tới nghìn gần nhất: 109.000đ / 3 → 36.000đ, 199.000đ / 12 → 17.000đ.
export function perMonthVnd(price: number, months: number) {
  if (months <= 0) return null;
  return Math.round(price / months / 1000) * 1000;
}

export type PlanNote = { popular: boolean; lines: string[] };

// shownPrice: số tiền đang in đậm trên thẻ gói (giá ưu đãi, giá theo mã, hay giá thường).
export function planNote(plan: ProPlan, shownPrice: number, locale: Locale): PlanNote {
  const text = proStrings(locale);
  const popular = plan.code === POPULAR_PLAN;
  if (isLifetime(plan)) return { popular, lines: [text.checkout.oneTimeShort] };
  if (isDayPlan(plan)) return { popular, lines: [text.cram] };
  const perMonth = perMonthVnd(shownPrice, plan.months);
  // Gói 1 tháng: giá đã là giá mỗi tháng, không nhắc lại.
  if (perMonth === null || plan.months <= 1) return { popular, lines: [] };
  const lines = [text.checkout.perMonth(formatVnd(perMonth))];
  if (plan.code === YEARLY_PLAN) lines.push(text.cheaperThan);
  return { popular, lines };
}
