"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { useResource } from "./use-resource";

// Nguồn người dùng (02/12/2026): mỗi nguồn (?ref= gắn vào link, hoặc trang dẫn tới) có bao nhiêu trình duyệt mới vào,
// bao nhiêu người đăng ký và bao nhiêu người đã trả tiền Pro, trong 1/7/30/90 ngày (lịch Việt Nam).
type Row = { source: string; visitors: number; signups: number; paid: number };
type Report = { days: number; rows: Row[] };

const PERIODS = [1, 7, 30, 90] as const;
const LINKS = ["threads", "fb", "unikorn", "vscode", "jetbrains"] as const;

const TEXT = {
  vi: {
    period: (days: number) => (days === 1 ? "Hôm nay" : `${days} ngày`),
    source: "Nguồn",
    visitors: "Lượt vào mới",
    signups: "Đăng ký",
    rate: "Tỉ lệ",
    paid: "Mua Pro",
    total: "Tổng",
    empty: "Chưa có số liệu trong khoảng này. Số liệu bắt đầu từ 02/12/2026.",
    error: "Chưa tải được số liệu.",
    note: "Lượt vào mới: mỗi trình duyệt chỉ tính một lần trong 30 ngày, không tính bot và người đã đăng nhập. Đăng ký được tính về nguồn đầu tiên của người đó.",
    linksTitle: "Link có gắn nguồn",
    linksLead: "Dùng các link này khi đăng bài để biết kênh nào mang người dùng về.",
    copy: "Chép",
    copied: "Đã chép",
  },
  en: {
    period: (days: number) => (days === 1 ? "Today" : `${days} days`),
    source: "Source",
    visitors: "New visitors",
    signups: "Sign-ups",
    rate: "Rate",
    paid: "Paid Pro",
    total: "Total",
    empty: "No data in this period yet. Tracking started on 2 Dec 2026.",
    error: "Could not load the numbers.",
    note: "New visitors: each browser counts once per 30 days; bots and signed-in members are not counted. A sign-up is credited to that person's first source.",
    linksTitle: "Tagged links",
    linksLead: "Use these links when posting to see which channel brings members.",
    copy: "Copy",
    copied: "Copied",
  },
} satisfies Record<Locale, unknown>;

const rate = (signups: number, visitors: number) => (visitors > 0 ? `${((signups / visitors) * 100).toFixed(1)}%` : "—");

function TaggedLink({ url, labels }: { url: string; labels: { copy: string; copied: string } }) {
  const { isCopied, copy } = useCopy();
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border px-4 py-2 last:border-b-0">
      <code className="min-w-0 truncate font-mono text-meta text-foreground">{url}</code>
      <Button type="button" size="sm" variant="ghost" onClick={() => void copy(url)} aria-live="polite">
        {isCopied ? <Check /> : <Copy />}
        {isCopied ? labels.copied : labels.copy}
      </Button>
    </li>
  );
}

export function SourcesPanel({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const { data, error } = useResource<Report>(`/admin/acquisition?days=${days}`);
  const rows = data?.rows ?? [];
  const total = rows.reduce((sum, row) => ({ visitors: sum.visitors + row.visitors, signups: sum.signups + row.signups, paid: sum.paid + row.paid }), { visitors: 0, signups: 0, paid: 0 });

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <div role="group" aria-label={t.source} className="flex flex-wrap gap-1">
          {PERIODS.map((period) => (
            <Button key={period} type="button" size="sm" variant={period === days ? "default" : "outline"} aria-pressed={period === days} onClick={() => setDays(period)}>
              {t.period(period)}
            </Button>
          ))}
        </div>
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{t.source}</TableHead>
                <TableHead className="text-right">{t.visitors}</TableHead>
                <TableHead className="text-right">{t.signups}</TableHead>
                <TableHead className="text-right">{t.rate}</TableHead>
                <TableHead className="pr-5 text-right">{t.paid}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    {error ? t.error : data ? t.empty : "…"}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((row) => (
                <TableRow key={row.source}>
                  <TableCell className="pl-5 font-medium">{row.source}</TableCell>
                  <TableCell className="text-right tabular-nums">{row.visitors}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", row.signups > 0 && "font-semibold text-foreground")}>{row.signups}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">{rate(row.signups, row.visitors)}</TableCell>
                  <TableCell className="pr-5 text-right tabular-nums">{row.paid}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            {rows.length > 1 && (
              <TableFooter>
                <TableRow>
                  <TableCell className="pl-5 font-semibold">{t.total}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{total.visitors}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{total.signups}</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">{rate(total.signups, total.visitors)}</TableCell>
                  <TableCell className="pr-5 text-right font-semibold tabular-nums">{total.paid}</TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
        <p className="text-meta text-muted-foreground">{t.note}</p>
      </div>
      <section aria-labelledby="tagged-links">
        <h2 id="tagged-links" className="text-item text-foreground">
          {t.linksTitle}
        </h2>
        <p className="mt-1 text-ui text-muted-foreground">{t.linksLead}</p>
        <ul className="mt-3 border border-border bg-card">
          {LINKS.map((ref) => (
            <TaggedLink key={ref} url={`https://steelreed.com/?ref=${ref}`} labels={t} />
          ))}
        </ul>
      </section>
    </div>
  );
}
