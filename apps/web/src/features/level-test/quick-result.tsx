import { levelTestStrings } from "./strings";
import { quickStrings } from "./quick-strings";
import { QUICK_TOTAL, type QuickResult } from "./quick";
import { levelLabel } from "./scoring";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Phần số của kết quả thử nhanh, dùng chung cho màn kết quả và trang chia sẻ: nhãn "ước lượng", cấp độ, điểm với tám vạch, mảng
// mạnh nhất và yếu nhất. `title`: h1 của trang chia sẻ (màn kết quả thì cấp độ là h1).
export function QuickResultSummary({ locale, result, title }: { locale: Locale; result: QuickResult; title?: string }) {
  const t = quickStrings(locale);
  const areas = levelTestStrings(locale).areas;
  const Level = title ? "p" : "h1";
  return (
    <>
      <p className="text-meta font-semibold text-primary">{t.label}</p>
      {title && <h1 className="mt-2 text-subhead text-balance text-foreground">{title}</h1>}
      <Level className="mt-2 text-display font-semibold text-foreground">{levelLabel(result.level)}</Level>
      <p className="mt-1 text-lead tabular-nums text-foreground">{t.score(result.score, QUICK_TOTAL)}</p>
      <div className="mt-3 grid max-w-xs grid-cols-8 gap-1" aria-hidden>
        {Array.from({ length: QUICK_TOTAL }, (_, index) => (
          <span key={index} className={cn("h-1.5", index < result.score ? "bg-primary" : "bg-muted")} />
        ))}
      </div>
      <dl className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <div>
          <dt className="text-meta text-muted-foreground">{t.strong}</dt>
          <dd className="mt-1 text-ui font-semibold text-foreground">{result.strong ? areas[result.strong] : t.strongNone}</dd>
        </div>
        <div>
          <dt className="text-meta text-muted-foreground">{t.weak}</dt>
          <dd className="mt-1 text-ui font-semibold text-foreground">{result.weak ? areas[result.weak] : t.weakNone}</dd>
        </div>
      </dl>
    </>
  );
}
