import { levelTestStrings } from "./strings";
import { LevelReveal } from "./level-dial";
import { quickStrings } from "./quick-strings";
import { QUICK_TOTAL, type QuickResult } from "./quick";
import { levelLabel } from "./scoring";
import type { Locale } from "@/lib/i18n";

// Phần số của kết quả thử nhanh, dùng chung cho màn kết quả và trang chia sẻ: nhãn "ước lượng", cấp độ, điểm với tám vạch, mảng
// mạnh nhất và yếu nhất. `title`: h1 của trang chia sẻ (màn kết quả thì cấp độ là h1).
export function QuickResultSummary({ locale, result, title }: { locale: Locale; result: QuickResult; title?: string }) {
  const t = quickStrings(locale);
  const areas = levelTestStrings(locale).areas;
  const Level = title ? "p" : "h1";
  return (
    <>
      {/* Mảng navy tràn tới mép thẻ (thẻ đệm p-5 sm:p-8). */}
      <div className="level-result -mx-5 -mt-5 sm:-mx-8 sm:-mt-8">
        {title && <h1 className="mb-3 text-subhead text-balance">{title}</h1>}
        <p className="mb-3 text-ui font-semibold">{t.label}</p>
        <LevelReveal level={result.level} />
        <Level className="level-name">{levelLabel(result.level)}</Level>
        <p className="level-score">{t.score(result.score, QUICK_TOTAL)}</p>
      </div>
      <dl className="mt-6 grid gap-4 sm:grid-cols-2">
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
