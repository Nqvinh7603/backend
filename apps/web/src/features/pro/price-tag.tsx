import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";
import { timedPromoUntil } from "./deal";
import { DealCountdown } from "./deal-countdown";
import { discountLine } from "./max";
import { formatVnd, isDayPlan, type ProPlan } from "./types";
import { showsCodeError, percentOff, planPrice, type VoucherQuote } from "./voucher";

// Giá một gói: giá đang áp (đậm), giá thường gạch ngang + "Ưu đãi ra mắt — còn N suất" khi còn ưu đãi.
// quote (trang thanh toán, sau khi nhập mã): giá theo báo giá của API, kèm dòng mã đã giảm bao nhiêu hoặc ưu đãi tốt hơn.
export function PriceTag({ locale, plan, className, quote }: { locale: Locale; plan: ProPlan; className?: string; quote?: VoucherQuote | null }) {
  const text = proStrings(locale);
  const v = text.checkout.voucher;
  const price = planPrice(plan, quote);
  const line = quote?.plans.find((item) => item.plan === plan.code);
  const until = timedPromoUntil(plan);
  return (
    <span className={className}>
      <span className="font-bold text-foreground tabular-nums">{formatVnd(price.price)}</span>
      {price.price < price.regular && <s className="ml-2 text-muted-foreground tabular-nums">{formatVnd(price.regular)}</s>}
      <span className="ml-1.5 whitespace-nowrap text-muted-foreground">/ {plan.lifetime ? text.lifetime : isDayPlan(plan) ? text.perDays(plan.days!) : text.perMonths(plan.months)}</span>
      {price.applied === "voucher" && <span className="mt-0.5 block text-meta font-semibold text-primary">{(price.error ? v.dealPlan : v.appliedPlan)(percentOff(price.price, price.regular))}</span>}
      {price.applied === "promo" && line?.voucherVnd != null && <span className="mt-0.5 block text-meta font-semibold text-primary">{v.promoBetterPlan}</span>}
      {price.applied === "promo" && line?.voucherVnd == null && price.remaining > 0 && (until ? (
        <span className="mt-0.5 block text-meta font-semibold text-primary">
          {plan.promo?.personal ? text.personalEndsIn : text.dealEndsIn} <DealCountdown until={until} locale={locale} format={plan.promo?.personal ? "hm" : undefined} />
        </span>
      ) : (
        <span className="mt-0.5 block text-meta font-semibold text-primary">{text.promo(price.remaining)}</span>
      ))}
      {plan.maxDiscount && price.price === plan.maxDiscount.priceVnd && price.price < price.regular && <span className="mt-0.5 block text-meta font-semibold text-primary">{discountLine(locale, plan.maxDiscount)}</span>}
      {(plan.bonusMonths ?? 0) > 0 && <span className="mt-0.5 block text-meta font-semibold text-primary">{text.bonus(plan.bonusMonths!)}</span>}
      {showsCodeError(quote, price.error) && <span className="mt-0.5 block text-meta text-muted-foreground">{v.errors[price.error!]}</span>}
    </span>
  );
}
