"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/lib/i18n";
import { LoadError } from "./list-states";
import { useResource } from "./use-resource";

// AWS lab (GET /api/admin/aws-labs/stats, quyền analytics.read): 14 ngày gần nhất. Lượt chạy, tỉ lệ đạt, thời gian chạy
// trung bình (từ lúc runner nhận tới lúc xong) và thời gian chờ máy (từ lúc gửi tới lúc runner nhận). Không có lượt nào thì
// không hiện gì (tính năng còn sau cờ aws_labs).
type Day = { day: string; runs: number; passed: number; failed: number; members: number; avgRunMs?: number | null; avgQueueMs?: number | null };
type LabStat = { lab: string; runs: number; passed: number; members: number; avgRunMs?: number | null };
export type AwsLabStats = { days: Day[]; labs: LabStat[] };

const TEXT = {
  vi: { title: "AWS lab (14 ngày)", runs: "Lượt chạy", passRate: "Tỉ lệ đạt", run: "Chạy TB", wait: "Chờ máy TB", day: "Ngày", members: "Người", failed: "Lỗi máy", lab: "Bài" },
  en: { title: "AWS labs (14 days)", runs: "Runs", passRate: "Pass rate", run: "Avg run", wait: "Avg wait", day: "Day", members: "Members", failed: "Runner errors", lab: "Lab" },
};

const seconds = (ms?: number | null) => (ms == null ? "–" : `${(ms / 1000).toFixed(1)} s`);
const rate = (passed: number, runs: number) => (runs > 0 ? `${Math.round((passed / runs) * 100)}%` : "–");

function weighted(days: Day[], pick: (d: Day) => number | null | undefined) {
  let sum = 0;
  let n = 0;
  for (const d of days) {
    const value = pick(d);
    if (value != null) {
      sum += value * d.runs;
      n += d.runs;
    }
  }
  return n > 0 ? sum / n : null;
}

export function AwsLabsBlock({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const stats = useResource<AwsLabStats>("/admin/aws-labs/stats?days=14");
  const data = stats.data;
  if (!data) return stats.error ? <LoadError locale={locale} message={stats.error} onRetry={stats.reload} /> : null;
  if (data.days.length === 0) return null;
  const runs = data.days.reduce((n, d) => n + d.runs, 0);
  const passed = data.days.reduce((n, d) => n + d.passed, 0);
  const cells = [
    { key: "runs", label: t.runs, value: String(runs) },
    { key: "rate", label: t.passRate, value: rate(passed, runs) },
    { key: "run", label: t.run, value: seconds(weighted(data.days, (d) => d.avgRunMs)) },
    { key: "wait", label: t.wait, value: seconds(weighted(data.days, (d) => d.avgQueueMs)) },
  ];
  return (
    <section aria-labelledby="aws-labs-stats" className="grid max-w-[60rem] gap-4">
      <h2 id="aws-labs-stats" className="text-ui font-semibold text-foreground">
        {t.title}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cells.map((cell) => (
          <div key={cell.key} className="grid gap-1 border border-border bg-card p-4">
            <span className="text-meta text-muted-foreground">{cell.label}</span>
            <span className="text-2xl font-semibold tabular-nums text-foreground">{cell.value}</span>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{t.day}</TableHead>
              <TableHead className="text-right">{t.runs}</TableHead>
              <TableHead className="text-right">{t.passRate}</TableHead>
              <TableHead className="text-right">{t.members}</TableHead>
              <TableHead className="text-right">{t.failed}</TableHead>
              <TableHead className="text-right">{t.run}</TableHead>
              <TableHead className="pr-5 text-right">{t.wait}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.days.map((d) => (
              <TableRow key={d.day}>
                <TableCell className="pl-5 tabular-nums">{d.day}</TableCell>
                <TableCell className="text-right tabular-nums">{d.runs}</TableCell>
                <TableCell className="text-right tabular-nums">{rate(d.passed, d.runs)}</TableCell>
                <TableCell className="text-right tabular-nums">{d.members}</TableCell>
                <TableCell className="text-right tabular-nums">{d.failed}</TableCell>
                <TableCell className="text-right tabular-nums">{seconds(d.avgRunMs)}</TableCell>
                <TableCell className="pr-5 text-right tabular-nums">{seconds(d.avgQueueMs)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="overflow-x-auto border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{t.lab}</TableHead>
              <TableHead className="text-right">{t.runs}</TableHead>
              <TableHead className="text-right">{t.passRate}</TableHead>
              <TableHead className="text-right">{t.members}</TableHead>
              <TableHead className="pr-5 text-right">{t.run}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.labs.map((l) => (
              <TableRow key={l.lab}>
                <TableCell className="pl-5 font-mono text-meta">{l.lab}</TableCell>
                <TableCell className="text-right tabular-nums">{l.runs}</TableCell>
                <TableCell className="text-right tabular-nums">{rate(l.passed, l.runs)}</TableCell>
                <TableCell className="text-right tabular-nums">{l.members}</TableCell>
                <TableCell className="pr-5 text-right tabular-nums">{seconds(l.avgRunMs)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
