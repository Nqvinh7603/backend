import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { filterLogs, firstIndexAtOrAfter, formatValue, highlightParts, indexAt, levelCounts, loggerCounts, niceTicks, panelTicks, pointCount, rowOffsets, timeAt, visibleRange, type LogFilter } from "./telemetry";
import type { LogEntry, LogLevel, Metrics } from "./types";

const LAB = path.resolve(__dirname, "../../../../api/src/main/resources/incident-labs/checkout-pool-exhaustion");
const metrics = JSON.parse(fs.readFileSync(path.join(LAB, "metrics.json"), "utf8")) as Metrics;
const logs = (JSON.parse(fs.readFileSync(path.join(LAB, "logs.json"), "utf8")) as { entries: LogEntry[] }).entries;
const all: LogFilter = { levels: new Set<LogLevel>(["ERROR", "WARN", "INFO", "DEBUG"]), logger: null, query: "", from: null, to: null };

const entry = (ts: string, level: LogLevel, logger: string, message: string, extra: Partial<LogEntry> = {}): LogEntry => ({ ts, level, logger, thread: "main", message, ...extra });
const sample = [
  entry("2026-11-27T12:00:00Z", "INFO", "a.Checkout", "POST /api/checkout 200"),
  entry("2026-11-27T12:01:00Z", "WARN", "b.PayGate", "Slow call POST /v2/charges"),
  entry("2026-11-27T12:02:00Z", "ERROR", "a.Checkout", "POST /api/checkout 503", { stack: "Caused by: SQLTransientConnectionException" }),
  entry("2026-11-27T12:03:00Z", "DEBUG", "c.Health", "GET /actuator/health 200", { traceId: "abc123" }),
];

describe("metrics axis", () => {
  it("Given the shipped lab, When indexing time, Then point i is start + i × step and the alert lands inside the series", () => {
    expect(pointCount(metrics)).toBe(240);
    expect(timeAt(metrics, 2)).toBe(Date.parse(metrics.start) + 60_000);
    expect(indexAt(metrics, Date.parse(metrics.alertAt))).toBe(132);
    expect(indexAt(metrics, 0)).toBe(0);
    expect(indexAt(metrics, Date.parse("2030-01-01T00:00:00Z"))).toBe(239);
  });

  it("Given a max value, When ticks are chosen, Then they start at 0, use a 1/2/2.5/5 step and cover the max", () => {
    expect(niceTicks(2016)).toEqual([0, 500, 1000, 1500, 2000, 2500]);
    expect(niceTicks(40.99)).toEqual([0, 10, 20, 30, 40, 50]);
    expect(niceTicks(10)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(4.2)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });

  it("Given a panel with a threshold above the data, When ticks are chosen, Then the threshold stays on the chart", () => {
    const ticks = panelTicks({ id: "x", title: { vi: "", en: "" }, unit: "%", threshold: 5, series: [{ id: "s", label: "s", values: [0.1, 0.4] }] });
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(5);
  });

  it("formats values with their unit in each language", () => {
    expect(formatValue(1234, "ms", "en")).toBe("1,234 ms");
    expect(formatValue(38.24, "%", "vi")).toBe("38,2%");
    expect(formatValue(10, "connections", "en")).toBe("10");
  });
});

describe("log filters", () => {
  it("Given level toggles, When some levels are off, Then only the chosen levels remain and the counts cover everything", () => {
    expect(filterLogs(sample, { ...all, levels: new Set<LogLevel>(["ERROR", "WARN"]) }).map((e) => e.level)).toEqual(["WARN", "ERROR"]);
    expect(levelCounts(sample)).toEqual({ ERROR: 1, WARN: 1, INFO: 1, DEBUG: 1 });
    const counts = levelCounts(logs);
    expect(counts.ERROR + counts.WARN + counts.INFO + counts.DEBUG).toBe(logs.length);
  });

  it("Given a logger and a search text, When filtered, Then the match is case-insensitive over message, trace id and stack trace", () => {
    expect(filterLogs(sample, { ...all, logger: "a.Checkout" })).toHaveLength(2);
    expect(filterLogs(sample, { ...all, query: "sqltransient" }).map((e) => e.level)).toEqual(["ERROR"]);
    expect(filterLogs(sample, { ...all, query: "ABC123" }).map((e) => e.level)).toEqual(["DEBUG"]);
    expect(filterLogs(sample, { ...all, query: "   " })).toHaveLength(4);
  });

  it("Given a time range, When filtered, Then both ends are included", () => {
    expect(filterLogs(sample, { ...all, from: Date.parse("2026-11-27T12:01:00Z"), to: Date.parse("2026-11-27T12:02:00Z") })).toHaveLength(2);
  });

  it("Given the shipped logs, When searching the pool timeout inside the incident window, Then there are hits and none outside it", () => {
    const from = Date.parse(metrics.incident.from);
    const to = Date.parse(metrics.incident.to);
    const hits = filterLogs(logs, { ...all, query: "Connection is not available" });
    expect(hits.length).toBeGreaterThan(10);
    expect(filterLogs(logs, { ...all, query: "Connection is not available", from, to: to + 5 * 60_000 })).toHaveLength(hits.length);
  });

  it("orders loggers by line count", () => {
    expect(loggerCounts(sample)[0]).toEqual({ logger: "a.Checkout", count: 2 });
  });

  it("Given a query, When highlighting, Then matches are split out without regex surprises", () => {
    expect(highlightParts("a.b A.B", "a.b")).toEqual([{ text: "a.b", match: true }, { text: " ", match: false }, { text: "A.B", match: true }]);
    expect(highlightParts("x(y", "(")).toEqual([{ text: "x", match: false }, { text: "(", match: true }, { text: "y", match: false }]);
    expect(highlightParts("abc", "")).toEqual([{ text: "abc", match: false }]);
  });

  it("Given the alert time, When jumping, Then the first line at or after it is found", () => {
    expect(firstIndexAtOrAfter(sample, Date.parse("2026-11-27T12:01:30Z"))).toBe(2);
    expect(firstIndexAtOrAfter(sample, Date.parse("2026-11-27T13:00:00Z"))).toBe(3);
    expect(firstIndexAtOrAfter([], 0)).toBe(0);
    const at = firstIndexAtOrAfter(logs, Date.parse(metrics.alertAt));
    expect(Date.parse(logs[at].ts)).toBeGreaterThanOrEqual(Date.parse(metrics.alertAt));
    expect(Date.parse(logs[at - 1].ts)).toBeLessThan(Date.parse(metrics.alertAt));
  });
});

describe("virtual list window", () => {
  it("Given rows of mixed height, When scrolled, Then only rows meeting the viewport (plus overscan) are drawn", () => {
    const offsets = rowOffsets([10, 10, 50, 10, 10, 10]);
    expect(offsets).toEqual([0, 10, 20, 70, 80, 90, 100]);
    expect(visibleRange(offsets, 0, 15, 0)).toEqual({ first: 0, last: 2 });
    expect(visibleRange(offsets, 25, 10, 0)).toEqual({ first: 2, last: 3 });
    expect(visibleRange(offsets, 75, 100, 1)).toEqual({ first: 2, last: 6 });
  });
});
