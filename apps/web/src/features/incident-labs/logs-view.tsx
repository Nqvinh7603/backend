"use client";

import { ChevronRight, LocateFixed } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";
import type { IncidentStrings } from "./strings";
import { clockUtc, filterLogs, firstIndexAtOrAfter, highlightParts, LOG_LEVELS, levelCounts, loggerCounts, rowOffsets, visibleRange } from "./telemetry";
import type { LogEntry, LogLevel, Metrics } from "./types";

// Log của sự cố (~1.000–1.300 dòng): danh sách ảo (chỉ vẽ các dòng trong khung nhìn), lọc theo mức, logger, chữ tìm, khoảng giờ.
// Mỗi dòng cao cố định; dòng đang mở (thread, trace, message đầy đủ, stack trace) cao theo số dòng chữ, không xuống dòng
// tự động (cuộn ngang trong khối), nên chiều cao tính trước được và danh sách ảo không phải đo DOM.
const ROW = 28;
const LINE = 18;
const LEVEL_TONE: Record<LogLevel, string> = { ERROR: "text-destructive", WARN: "text-warning", INFO: "text-primary", DEBUG: "text-muted-foreground" };

type Range = "all" | "incident" | "custom";

const linesOf = (entry: LogEntry) => 1 + entry.message.split("\n").length + (entry.stack ? 1 + entry.stack.split("\n").length : 0);
const expandedHeight = (entry: LogEntry) => ROW + 16 + linesOf(entry) * LINE + 16;
const timeOf = (iso: string) => iso.slice(11, 23);

// "HH:MM" hay "HH:MM:SS" (UTC) trên ngày của sự cố → ms; sai định dạng thì null (bỏ đầu đó của khoảng).
function parseClock(day: string, value: string) {
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const ms = Date.parse(`${day}T${value.length === 5 ? `${value}:00` : value}Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function LogsView({ entries, metrics, t }: { entries: LogEntry[]; metrics: Metrics; t: IncidentStrings }) {
  const [levels, setLevels] = useState<Set<LogLevel>>(() => new Set(LOG_LEVELS));
  const [logger, setLogger] = useState<string>("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [range, setRange] = useState<Range>("all");
  const day = metrics.start.slice(0, 10);
  const [custom, setCustom] = useState({ from: clockUtc(Date.parse(metrics.incident.from)), to: clockUtc(Date.parse(metrics.incident.to)) });
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [flash, setFlash] = useState<string | null>(null);
  const counts = useMemo(() => levelCounts(entries), [entries]);
  const loggers = useMemo(() => loggerCounts(entries), [entries]);

  const bounds = range === "incident" ? { from: Date.parse(metrics.incident.from), to: Date.parse(metrics.incident.to) } : range === "custom" ? { from: parseClock(day, custom.from), to: parseClock(day, custom.to) } : { from: null, to: null };
  const shown = useMemo(() => filterLogs(entries, { levels, logger: logger || null, query: deferredQuery, from: bounds.from, to: bounds.to }), [entries, levels, logger, deferredQuery, bounds.from, bounds.to]);
  const keyOf = (entry: LogEntry, index: number) => `${entry.ts}-${entry.traceId ?? ""}-${index}`;
  // Khoá dòng theo vị trí trong toàn bộ log (không đổi khi lọc).
  const positions = useMemo(() => new Map(entries.map((entry, index) => [entry, index])), [entries]);
  const heights = useMemo(() => shown.map((entry) => (open.has(keyOf(entry, positions.get(entry) ?? 0)) ? expandedHeight(entry) : ROW)), [shown, open, positions]);
  const offsets = useMemo(() => rowOffsets(heights), [heights]);

  const scroller = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 600 });
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const update = () => setView({ top: element.scrollTop, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { first, last } = visibleRange(offsets, view.top, view.height);

  function toggleLevel(level: LogLevel) {
    setLevels((current) => {
      const next = new Set(current);
      if (next.has(level)) next.delete(level);
      else next.add(level);
      return next;
    });
  }

  function toggleRow(key: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function jumpToAlert() {
    if (!shown.length) return;
    const index = firstIndexAtOrAfter(shown, Date.parse(metrics.alertAt));
    scroller.current?.scrollTo({ top: Math.max(0, offsets[index] - ROW * 2) });
    const key = keyOf(shown[index], positions.get(shown[index]) ?? 0);
    setFlash(key);
    window.setTimeout(() => setFlash((current) => (current === key ? null : current)), 1600);
  }

  function clearFilters() {
    setLevels(new Set(LOG_LEVELS));
    setLogger("");
    setQuery("");
    setRange("all");
  }

  const control = "h-9 border border-border-strong bg-background px-2 text-ui text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="group" aria-label={t.levelsLabel} className="flex">
          {LOG_LEVELS.map((level) => {
            const isOn = levels.has(level);
            return (
              <button
                key={level}
                type="button"
                aria-pressed={isOn}
                onClick={() => toggleLevel(level)}
                className={cn(
                  "-ml-px inline-flex h-9 cursor-pointer items-center gap-1.5 border border-border-strong px-2.5 font-mono text-meta font-medium transition-colors first:ml-0 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                  isOn ? "bg-primary-light text-foreground" : "bg-background text-muted-foreground line-through decoration-1 hover:bg-item-hover",
                )}
              >
                <span className={cn("font-semibold", isOn && LEVEL_TONE[level])}>{t.levelLabel[level]}</span>
                <span className="tabular-nums text-muted-foreground">{counts[level]}</span>
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-2">
          <span className="sr-only">{t.loggerLabel}</span>
          <select value={logger} onChange={(event) => setLogger(event.target.value)} className={cn(control, "max-w-[15rem] cursor-pointer font-mono text-meta")}>
            <option value="">{t.allLoggers}</option>
            {loggers.map((item) => (
              <option key={item.logger} value={item.logger}>
                {item.logger} ({item.count})
              </option>
            ))}
          </select>
        </label>
        <SearchInput value={query} onValueChange={setQuery} onClear={() => setQuery("")} clearLabel={t.clearSearch} placeholder={t.searchPlaceholder} aria-label={t.search} className="w-full min-w-[12rem] flex-1 sm:w-auto" inputClassName="h-9" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="radiogroup" aria-label={t.range} className="flex">
          {(["all", "incident", "custom"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={range === value}
              onClick={() => setRange(value)}
              className={cn(
                "-ml-px inline-flex h-9 cursor-pointer items-center border border-border-strong px-3 text-ui transition-colors first:ml-0 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                range === value ? "bg-primary-light font-semibold text-foreground" : "bg-background text-muted-foreground hover:bg-item-hover",
              )}
            >
              {value === "all" ? t.rangeAll : value === "incident" ? t.rangeIncident : t.rangeCustom}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <span className="flex items-center gap-2 text-meta text-muted-foreground">
            <label className="flex items-center gap-1.5">
              {t.from}
              <input type="time" step={1} value={custom.from} onChange={(event) => setCustom((c) => ({ ...c, from: event.target.value }))} className={cn(control, "w-[7.5rem] tabular-nums")} />
            </label>
            <label className="flex items-center gap-1.5">
              {t.to}
              <input type="time" step={1} value={custom.to} onChange={(event) => setCustom((c) => ({ ...c, to: event.target.value }))} className={cn(control, "w-[7.5rem] tabular-nums")} />
            </label>
            {t.utc}
          </span>
        )}
        <Button variant="outline" size="sm" onClick={jumpToAlert} disabled={!shown.length} className="h-9">
          <LocateFixed className="size-4" aria-hidden="true" />
          {t.jumpToAlert}
        </Button>
        <span className="ml-auto text-meta text-muted-foreground tabular-nums" aria-live="polite">
          {t.shown(shown.length, entries.length)}
        </span>
      </div>

      <div className="mt-3 border border-border bg-card">
        <div ref={scroller} onScroll={(event) => setView({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })} className="incident-log-scroll h-[min(68dvh,640px)] overflow-y-auto" role="list" aria-label={t.tabs.logs}>
          {shown.length === 0 ? (
            <div className="flex h-full flex-col items-start justify-center gap-3 px-4">
              <p className="text-desc text-muted-foreground">{t.noLogs}</p>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                {t.clearFilters}
              </Button>
            </div>
          ) : (
            <div className="relative" style={{ height: offsets[shown.length] }}>
              {shown.slice(first, last).map((entry, offset) => {
                const index = first + offset;
                const key = keyOf(entry, positions.get(entry) ?? 0);
                const isOpen = open.has(key);
                return (
                  <div key={key} role="listitem" className={cn("absolute inset-x-0 border-b border-border/60", flash === key && "bg-diff-flash", isOpen && "bg-muted/50")} style={{ top: offsets[index], height: heights[index] }}>
                    <button
                      type="button"
                      onClick={() => toggleRow(key)}
                      aria-expanded={isOpen}
                      className="flex h-7 w-full cursor-pointer items-center gap-2 px-2 text-left font-mono text-meta transition-colors hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-3"
                    >
                      <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", isOpen && "rotate-90", !entry.stack && "opacity-40")} aria-hidden="true" />
                      <span className="shrink-0 text-muted-foreground tabular-nums">{timeOf(entry.ts)}</span>
                      <span className={cn("w-10 shrink-0 font-semibold", LEVEL_TONE[entry.level])}>{entry.level}</span>
                      <span className="hidden w-48 shrink-0 truncate text-muted-foreground lg:block" title={entry.logger}>
                        {entry.logger}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-foreground">
                        <Highlighted text={entry.message.split("\n")[0]} query={deferredQuery} />
                      </span>
                    </button>
                    {isOpen && (
                      <div className="overflow-x-auto px-3 pt-2 pb-2 pl-8 font-mono text-meta leading-[18px]">
                        <p className="whitespace-pre text-muted-foreground">
                          {t.thread} {entry.thread}
                          {entry.traceId ? `   ${t.trace} ${entry.traceId}` : ""}
                          {`   ${entry.logger}`}
                        </p>
                        <p className="whitespace-pre text-foreground">
                          <Highlighted text={entry.message} query={deferredQuery} />
                        </p>
                        {entry.stack && (
                          <>
                            <p className="whitespace-pre font-sans font-semibold text-muted-foreground">{t.stack}</p>
                            <pre className="text-destructive/90">
                              <Highlighted text={entry.stack} query={deferredQuery} />
                            </pre>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightParts(text, query).map((part, i) =>
        part.match ? (
          <mark key={i} className="bg-warning-bg text-foreground">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}
