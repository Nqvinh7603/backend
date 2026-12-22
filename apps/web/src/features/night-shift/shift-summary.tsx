import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatLoss, rankOf, rightAnswers, ROUND_TOTAL, type ShiftResult } from "./game";
import { nightStrings } from "./strings";

// Phần số của một ca, dùng chung cho màn kết quả và trang chia sẻ: tiền lỗ, số PR đúng với mười vạch, danh hiệu.
// `title`: h1 của trang chia sẻ (màn kết quả thì tiền lỗ là h1).
export function ShiftSummary({ locale, result, title }: { locale: Locale; result: ShiftResult; title?: string }) {
  const t = nightStrings(locale);
  const right = rightAnswers(result);
  const rank = rankOf(right);
  const label = title ? t.sharedLoss : t.resultLabel;
  const Loss = title ? "p" : "h1";
  return (
    <>
      {title && <h1 className="mb-5 text-subhead text-balance text-foreground">{title}</h1>}
      <Loss>
        <span className="block text-ui font-normal text-muted-foreground">{label}</span>{" "}
        <span className={cn("mt-1 block text-display font-semibold tabular-nums", result.loss > 0 ? "text-destructive" : "text-success")}>{formatLoss(locale, result.loss)}</span>
      </Loss>
      <p className="mt-5 text-lead font-semibold tabular-nums text-foreground">{t.score(right, ROUND_TOTAL)}</p>
      <div className="mt-2 grid max-w-xs grid-cols-10 gap-1" aria-hidden>
        {Array.from({ length: ROUND_TOTAL }, (_, index) => (
          <span key={index} className={cn("h-1.5", index < right ? "bg-primary" : "bg-muted")} />
        ))}
      </div>
      <p className="mt-5 text-subhead text-pretty text-foreground">{t.ranks[rank]}</p>
      <p className="mt-1 max-w-prose text-body text-pretty text-muted-foreground">{t.rankNotes[rank]}</p>
    </>
  );
}
