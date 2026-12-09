import { Check } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { planCards, type Plan } from "./scoring";
import { levelTestStrings } from "./strings";

// "Theo gói của bạn": Miễn phí / Pro, thêm Pro Max khi người xem thấy được Max. Gói đang dùng được tô và ghi "Gói hiện tại";
// khách (current = null) thấy thẻ Pro nổi như trước để gợi ý. maxVisible = Max đã ra mắt (mọi người) hoặc nhân sự xem trước.
export function TierCards({ locale, maxVisible, current }: { locale: Locale; maxVisible: boolean; current: Plan | null }) {
  const t = levelTestStrings(locale);
  const plans = planCards(maxVisible, current);
  const cards = { free: t.tierFree, pro: t.tierPro, max: t.tierMax } satisfies Record<Plan, { name: string; items: string[] }>;
  const highlighted = current ?? "pro";
  return (
    <div className={cn("mt-3 grid gap-4 sm:grid-cols-2", plans.length === 3 && "xl:grid-cols-3")}>
      {plans.map((plan) => {
        const tier = cards[plan];
        const isCurrent = plan === current;
        return (
          <div key={plan} data-plan={plan} data-current={isCurrent || undefined} className={cn("border p-5", plan === highlighted ? "border-primary/40 bg-primary-light" : "border-border bg-card")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-ui font-semibold text-foreground">{tier.name}</p>
              {isCurrent && <span className="border border-primary/40 px-1.5 py-0.5 text-caption font-semibold text-primary">{t.currentTier}</span>}
            </div>
            <ul className="mt-2 space-y-1.5">
              {tier.items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-body text-muted-foreground">
                  <Check className="mt-1 size-3.5 shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
