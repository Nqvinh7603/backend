import type { Locale } from "@/lib/i18n";
import { proStrings } from "./strings";
import { effectivePrice, formatVnd, type ProPlan } from "./types";

// Giá một gói: giá đang áp (đậm), giá thường gạch ngang + "Ưu đãi ra mắt — còn N suất" khi còn ưu đãi.
export function PriceTag({ locale, plan, className }: { locale: Locale; plan: ProPlan; className?: string }) {
  const text = proStrings(locale);
  const price = effectivePrice(plan);
  return (
    <span className={className}>
      <span className="font-bold text-foreground tabular-nums">{formatVnd(price.price)}</span>
      {price.isPromo && <s className="ml-2 text-muted-foreground tabular-nums">{formatVnd(price.regular)}</s>}
      <span className="ml-1.5 text-muted-foreground">/ {text.perMonths(plan.months)}</span>
      {price.isPromo && <span className="mt-0.5 block text-meta font-semibold text-primary">{text.promo(price.remaining)}</span>}
    </span>
  );
}
