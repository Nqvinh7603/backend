import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { dealLeft } from "./deal";
import { formatVnd, isMaxPlan, planOrder, type ProPlan } from "./types";

// Giá sắp đổi và ngày ngừng bán, báo trước cho người mua (01/01/2027). Không đọc đồng hồ: tới ngày đó API gửi giá mới ở
// priceVnd, bỏ nextPrice* và bỏ gói đã ngừng bán khỏi danh sách, nên dòng báo tự mất.
export type PlanChange = Pick<ProPlan, "nextPriceVnd" | "nextPriceFrom" | "availableUntil">;

// Ngày theo giờ Việt Nam: 01/01/2027, Jan 1, 2027.
export function changeDay(iso: string, locale: Locale) {
  const parts = locale === "vi" ? ({ day: "2-digit", month: "2-digit" } as const) : ({ day: "numeric", month: "short" } as const);
  return new Intl.DateTimeFormat(intlLocale(locale), { ...parts, year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
}

// Một dòng dưới giá của gói; null khi gói không có gì sắp đổi.
export function planChangeLine(plan: PlanChange, locale: Locale): string | null {
  if (plan.availableUntil) return locale === "vi" ? `Ngừng bán từ ${changeDay(plan.availableUntil, locale)}` : `No longer sold from ${changeDay(plan.availableUntil, locale)}`;
  if (!plan.nextPriceVnd || !plan.nextPriceFrom) return null;
  return `${locale === "vi" ? "Từ" : "From"} ${changeDay(plan.nextPriceFrom, locale)}: ${formatVnd(plan.nextPriceVnd)}`;
}

// Lúc giá đổi hoặc gói ngừng bán (ngừng bán đi trước, như planChangeLine); null khi không có gì sắp đổi.
export function planChangeAt(plan: PlanChange): string | null {
  return plan.availableUntil ?? (plan.nextPriceVnd ? plan.nextPriceFrom : null) ?? null;
}

const COUNTDOWN_DAYS = 7;
// Bảy ngày cuối, dòng báo thành đếm ngược từng giây tới đúng lúc đổi giá. Còn xa hơn hoặc đã tới giờ: null, giữ dòng ghi ngày.
export function planChangeCountdown(plan: PlanChange, now: number, locale: Locale): string | null {
  const left = Date.parse(planChangeAt(plan) ?? "") - now;
  if (!Number.isFinite(left) || left <= 0 || left > COUNTDOWN_DAYS * 86_400_000) return null;
  const clock = dealLeft(left, locale);
  if (plan.availableUntil) return locale === "vi" ? `Còn ${clock} là ngừng bán` : `${clock} until it leaves sale`;
  const next = formatVnd(plan.nextPriceVnd!);
  return locale === "vi" ? `Còn ${clock}, sau đó ${next}` : `${clock} left, then ${next}`;
}

export type PriceChange = { day: string; rows: { code: string; name: string; now: string; next: string | null }[] };

// Bảng "Giá từ <ngày>" ở trang chính sách: các gói đổi vào ngày gần nhất, next null là ngừng bán. Không gói nào đổi: null.
export function priceChange(plans: ProPlan[] | null, locale: Locale): PriceChange | null {
  const changing = (plans ?? []).filter((plan) => planChangeAt(plan) !== null);
  if (changing.length === 0) return null;
  const first = Math.min(...changing.map((plan) => Date.parse(planChangeAt(plan)!)));
  const rows = changing
    .filter((plan) => Date.parse(planChangeAt(plan)!) === first)
    .sort((a, b) => Number(isMaxPlan(a)) - Number(isMaxPlan(b)) || planOrder(a, b))
    .map((plan) => ({ code: plan.code, name: plan.name, now: formatVnd(plan.priceVnd), next: plan.availableUntil ? null : formatVnd(plan.nextPriceVnd!) }));
  return { day: changeDay(new Date(first).toISOString(), locale), rows };
}
