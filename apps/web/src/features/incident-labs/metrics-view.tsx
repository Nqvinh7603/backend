"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { IncidentStrings } from "./strings";
import { clockUtc, formatValue, indexAt, panelTicks, pointCount, timeAt } from "./telemetry";
import type { MetricPanel, Metrics } from "./types";
import "./incident-labs.css";

// Biểu đồ đường SVG tự vẽ, không thư viện: dữ liệu nhỏ và tĩnh (5–8 panel × 240 điểm, đã có sẵn trong telemetry), chỉ cần
// đường, vùng sự cố, vạch alert, ngưỡng và crosshair. Một thư viện biểu đồ (Recharts, visx…) thêm 50–100 KB JS cho màn chỉ
// chủ site mở. Quy tắc theo skill dataviz: trục y từ 0, một trục, nét 2px, lưới mờ, chú giải khi ≥ 2 đường, tooltip là lớp
// thêm (mọi số vẫn đọc được ở bảng), crosshair dùng chung cho mọi panel để so hình dạng các đường theo cùng một mốc giờ.

const HEIGHT = 176;
const MARGIN = { top: 14, right: 12, bottom: 24, left: 44 };
const SERIES_COLORS = ["var(--viz-1)", "var(--viz-2)"];

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function MetricsView({ metrics, t, locale }: { metrics: Metrics; t: IncidentStrings; locale: Locale }) {
  const [hover, setHover] = useState<{ index: number; panel: string } | null>(null);
  return (
    <div className="incident-viz">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-meta text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-4 bg-(--viz-window) outline outline-1 -outline-offset-1 outline-destructive/30" aria-hidden="true" />
          {t.incidentWindow} {clockUtc(Date.parse(metrics.incident.from))}–{clockUtc(Date.parse(metrics.incident.to))}
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width="10" height="14" aria-hidden="true">
            <line x1="5" x2="5" y1="0" y2="14" stroke="var(--viz-alert)" strokeWidth="1.5" strokeDasharray="3 2" />
          </svg>
          {t.alertMarker} {clockUtc(Date.parse(metrics.alertAt))} {t.utc}
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width="16" height="10" aria-hidden="true">
            <line x1="0" x2="16" y1="5" y2="5" stroke="var(--viz-threshold)" strokeWidth="1.5" strokeDasharray="4 3" />
          </svg>
          {t.threshold}
        </span>
      </div>
      <div className="@container mt-4">
        <div className="grid grid-cols-1 gap-4 @[44rem]:grid-cols-2 @[92rem]:grid-cols-3">
          {metrics.panels.map((panel) => (
            <PanelChart key={panel.id} panel={panel} metrics={metrics} t={t} locale={locale} hover={hover} onHover={setHover} />
          ))}
        </div>
      </div>
      <p className="mt-3 text-meta text-muted-foreground">{t.metricsNote}</p>
    </div>
  );
}

type PanelProps = { panel: MetricPanel; metrics: Metrics; t: IncidentStrings; locale: Locale; hover: { index: number; panel: string } | null; onHover: (value: { index: number; panel: string } | null) => void };

function PanelChart({ panel, metrics, t, locale, hover, onHover }: PanelProps) {
  const { ref, width } = useWidth();
  const [isTableOpen, setTableOpen] = useState(false);
  const n = pointCount(metrics);
  const ticks = panelTicks(panel);
  const top = ticks[ticks.length - 1] || 1;
  const plotW = Math.max(1, width - MARGIN.left - MARGIN.right);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (i: number) => MARGIN.left + (n > 1 ? (i / (n - 1)) * plotW : 0);
  const y = (v: number) => MARGIN.top + (1 - Math.min(v, top) / top) * plotH;
  const from = indexAt(metrics, Date.parse(metrics.incident.from));
  const to = indexAt(metrics, Date.parse(metrics.incident.to));
  const alert = indexAt(metrics, Date.parse(metrics.alertAt));
  const title = panel.title[locale];
  const unit = (v: number) => formatValue(v, panel.unit, locale);
  const index = hover?.index ?? null;
  const isActive = hover?.panel === panel.id;

  // Nhãn giờ cách nhau ≥ 64px: mỗi 30, 60 hay 120 phút tuỳ bề ngang.
  const perHour = 3600 / metrics.stepSec;
  const labelStep = [perHour / 2, perHour, perHour * 2].find((step) => (step / Math.max(1, n - 1)) * plotW >= 64) ?? perHour * 2;
  const xTicks: number[] = [];
  for (let i = 0; i < n; i += labelStep) xTicks.push(i);

  function pick(event: PointerEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / Math.max(1, box.width);
    onHover({ index: Math.round(Math.min(1, Math.max(0, ratio)) * (n - 1)), panel: panel.id });
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const current = index ?? alert;
    const step = event.shiftKey ? 10 : 1;
    const next = event.key === "ArrowRight" ? current + step : event.key === "ArrowLeft" ? current - step : event.key === "Home" ? 0 : event.key === "End" ? n - 1 : null;
    if (next === null) return;
    event.preventDefault();
    onHover({ index: Math.min(n - 1, Math.max(0, next)), panel: panel.id });
  }

  const peak = panel.series.map((series) => {
    const max = Math.max(...series.values);
    return `${series.label} ${unit(max)} (${clockUtc(timeAt(metrics, series.values.indexOf(max)))})`;
  });

  return (
    <figure className="flex min-w-0 flex-col overflow-clip rounded-2xl border border-border bg-card">
      <figcaption className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-3 py-2">
        <span className="min-w-0 flex-[1_1_14rem] text-ui font-semibold text-foreground">{title}</span>
        {panel.series.length > 1 && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {panel.series.map((series, s) => (
              <span key={series.id} className="inline-flex items-center gap-1.5 text-meta text-muted-foreground">
                <span className="h-0.5 w-3.5" style={{ background: SERIES_COLORS[s % 2] }} aria-hidden="true" />
                {series.label}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div
        ref={ref}
        className="relative px-1 pt-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        tabIndex={0}
        role="img"
        aria-label={`${title}. ${peak.join("; ")}`}
        onKeyDown={onKey}
        onBlur={() => isActive && onHover(null)}
      >
        {width > 0 && n > 0 && (
          <svg width={width} height={HEIGHT} className="block select-none" aria-hidden="true">
            <rect x={x(from)} y={MARGIN.top} width={Math.max(1, x(to) - x(from))} height={plotH} fill="var(--viz-window)" />
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} stroke="var(--viz-grid)" strokeWidth="1" />
                <text x={MARGIN.left - 6} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-muted-foreground font-sans text-meta tabular-nums">
                  {formatValue(tick, panel.unit === "%" ? "%" : "", locale)}
                </text>
              </g>
            ))}
            {xTicks.map((i) => (
              <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted-foreground font-sans text-meta tabular-nums">
                {clockUtc(timeAt(metrics, i))}
              </text>
            ))}
            {panel.threshold !== undefined && (
              <g>
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(panel.threshold)} y2={y(panel.threshold)} stroke="var(--viz-threshold)" strokeWidth="1.5" strokeDasharray="5 4" />
                <text x={MARGIN.left + 4} y={y(panel.threshold) - 4} className="fill-muted-foreground font-sans text-meta">
                  {t.threshold} {unit(panel.threshold)}
                </text>
              </g>
            )}
            <line x1={x(alert)} x2={x(alert)} y1={MARGIN.top - 4} y2={MARGIN.top + plotH} stroke="var(--viz-alert)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
            {panel.series.map((series, s) => (
              <path
                key={series.id}
                d={series.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}
                fill="none"
                stroke={SERIES_COLORS[s % 2]}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {index !== null && (
              <g>
                <line x1={x(index)} x2={x(index)} y1={MARGIN.top} y2={MARGIN.top + plotH} stroke="var(--foreground)" strokeWidth="1" opacity="0.45" />
                {panel.series.map((series, s) => (
                  <circle key={series.id} cx={x(index)} cy={y(series.values[index] ?? 0)} r="4" fill={SERIES_COLORS[s % 2]} stroke="var(--card)" strokeWidth="2" />
                ))}
              </g>
            )}
            <rect x={MARGIN.left} y={0} width={plotW} height={HEIGHT} fill="transparent" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => onHover(null)} style={{ touchAction: "pan-y" }} />
          </svg>
        )}
        {width === 0 && <div style={{ height: HEIGHT }} />}
        {isActive && index !== null && width > 0 && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-36 border border-border bg-popover px-3 py-2 shadow-popover"
            style={x(index) > width / 2 ? { right: width - x(index) + 10 } : { left: x(index) + 10 }}
            role="status"
          >
            <p className="text-meta text-muted-foreground tabular-nums">
              {clockUtc(timeAt(metrics, index), true)} {t.utc}
            </p>
            {panel.series.map((series, s) => (
              <p key={series.id} className="mt-1 flex items-center gap-2 text-meta">
                <span className="h-0.5 w-3" style={{ background: SERIES_COLORS[s % 2] }} aria-hidden="true" />
                <span className="font-semibold text-foreground tabular-nums">{unit(series.values[index] ?? 0)}</span>
                <span className="text-muted-foreground">{series.label}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className="mt-auto border-t border-border px-3">
        <button type="button" onClick={() => setTableOpen((open) => !open)} aria-expanded={isTableOpen} className="inline-flex min-h-8 cursor-pointer items-center text-meta font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          {isTableOpen ? t.hideTable : t.showTable}
        </button>
        {isTableOpen && <MetricTable panel={panel} metrics={metrics} t={t} unit={unit} />}
      </div>
    </figure>
  );
}

// Bảng thay cho biểu đồ (đọc bằng trình đọc màn hình, hay khi cần số chính xác): một dòng mỗi 5 phút.
function MetricTable({ panel, metrics, t, unit }: { panel: MetricPanel; metrics: Metrics; t: IncidentStrings; unit: (v: number) => string }) {
  const every = Math.max(1, Math.round(300 / metrics.stepSec));
  const rows: number[] = [];
  for (let i = 0; i < pointCount(metrics); i += every) rows.push(i);
  const alert = indexAt(metrics, Date.parse(metrics.alertAt));
  const isAlertRow = (i: number) => alert >= i && alert < i + every;
  return (
    <div className="mb-3 max-h-64 overflow-auto border border-border">
      <table className="w-full text-meta tabular-nums">
        <thead className="sticky top-0 bg-muted-solid">
          <tr>
            <th className="px-2 py-1 text-left font-semibold text-muted-foreground">{t.time}</th>
            {panel.series.map((series) => (
              <th key={series.id} className="px-2 py-1 text-right font-semibold text-muted-foreground">
                {series.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <tr key={i} className={cn("border-t border-border", isAlertRow(i) && "bg-primary-light")}>
              <td className="px-2 py-1 text-muted-foreground">{clockUtc(timeAt(metrics, i))}</td>
              {panel.series.map((series) => (
                <td key={series.id} className="px-2 py-1 text-right text-foreground">
                  {unit(series.values[i] ?? 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
