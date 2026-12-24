import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/date-picker";
import type { Locale } from "@/lib/i18n";
import { OPEN_ADS } from "./open-ads";
import type { JdStrings } from "./strings";
import "./open-ads.css";

// "Tin Java đang mở cần gì" (24/12/2026), cho người chưa có JD trong tay: nét bút dạ quang dài theo số tin ghi kỹ năng đó, một nút là ra
// lịch ôn theo chính các tin này. Số nào cũng in ra chữ và nằm cạnh tên, mép phải là chỗ của Otto.
export function OpenAds({ locale, t, onPlan }: { locale: Locale; t: JdStrings; onPlan: () => void }) {
  const { total, read, skills } = OPEN_ADS;
  return (
    <section id="tin-dang-mo" aria-labelledby="jd-open" className="scroll-mt-20">
      <div className="jd-open-top">
        <div className="min-w-0">
          <h2 id="jd-open" className="text-title-sm text-balance text-foreground sm:text-title">
            {t.openTitle(total)}
          </h2>
          <p className="mt-2 max-w-prose text-lead text-pretty text-muted-foreground">{t.openLead(total, formatDay(read, locale))}</p>
        </div>
        <Button type="button" size="lg" className="jd-open-cta" onClick={onPlan}>
          {t.openCta(total)}
        </Button>
      </div>
      <ol className="jd-open">
        {skills.map(({ id, name, count, brands }) => (
          <li key={id} style={{ "--share": count / total } as CSSProperties}>
            <span className="jd-open-count">
              {count}
              <span className="sr-only"> {t.openOf(total)}</span>
            </span>
            <span className="jd-open-bar">
              {name[locale]}
              {brands && <span className="jd-open-brands">{brands.map(([brand, own]) => `${brand}\u00a0${own}`).join(", ")}</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-ui text-pretty text-muted-foreground">{t.openNote}</p>
    </section>
  );
}
