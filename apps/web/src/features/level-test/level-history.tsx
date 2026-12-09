"use client";

import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { historySeries, levelLabel, type HistoryPoint, type TestLevel } from "./scoring";
import { levelTestStrings } from "./strings";

const LEVELS: TestLevel[] = ["junior", "middle", "senior"];

// Biểu đồ cấp độ theo thời gian (Pro): bậc thang Junior → Middle → Senior, mỗi điểm một bài đã xong, nhãn ngày dưới trục.
// Vẽ bằng SVG thuần (không thư viện biểu đồ): ba hàng cố định nên đọc được ngay "Junior 01/12 → Middle 15/12".
export function LevelHistory({ locale, points }: { locale: Locale; points: HistoryPoint[] }) {
  const t = levelTestStrings(locale);
  const series = historySeries(points).slice(-12);
  if (series.length === 0) return <p className="text-meta text-muted-foreground">{t.historyEmpty}</p>;
  const date = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit" });
  const width = 560;
  const height = 150;
  const left = 64;
  const right = 16;
  const top = 12;
  const rowGap = 44;
  const x = (index: number) => (series.length === 1 ? left + (width - left - right) / 2 : left + (index * (width - left - right)) / (series.length - 1));
  const y = (step: number) => top + (2 - step) * rowGap;
  const path = series.map((point, index) => `${index === 0 ? "M" : "H"}${x(index).toFixed(1)} V${y(point.step)}`).join(" ");
  const summary = series.map((point) => `${levelLabel(point.level)} ${date.format(new Date(point.finishedAt))}`).join(" → ");
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height + 20}`} className="h-auto w-full" role="img" aria-label={summary}>
        {LEVELS.map((level, step) => (
          <g key={level}>
            <line x1={left} x2={width - right} y1={y(step)} y2={y(step)} className="stroke-border" strokeDasharray="3 4" />
            <text x={0} y={y(step) + 4} className="fill-muted-foreground text-caption">
              {levelLabel(level)}
            </text>
          </g>
        ))}
        <path d={path} fill="none" className="stroke-primary" strokeWidth={2} />
        {series.map((point, index) => (
          <g key={point.publicId}>
            <circle cx={x(index)} cy={y(point.step)} r={4.5} className={point.verified ? "fill-primary" : "fill-card stroke-primary"} strokeWidth={2} />
            <text x={x(index)} y={height + 14} textAnchor="middle" className="fill-muted-foreground text-caption">
              {date.format(new Date(point.finishedAt))}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
