"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { AuditEntry, Page } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { EmptyRow, SkeletonRows, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { adminStrings } from "./strings";
import { PAGE_DEFAULTS, pagingQuery, readPaging } from "./table-state";
import { usePagedList } from "./use-paged-list";

const COLUMNS = 4;

// Nhật ký thao tác quản trị: ai làm gì, với ai, lúc nào. Mới nhất trước, phân trang ?page=&size= như bảng Người dùng.
// prefixes: chỉ các thao tác bắt đầu bằng một trong số này (Phân quyền › Nhật ký: feature., menu., role., user., invite.).
export function AuditPanel({ locale, prefixes = [] }: { locale: Locale; prefixes?: readonly string[] }) {
  const text = adminStrings(locale);
  const [params, setParams] = useUrlParams();
  const paging = readPaging(params);
  const query = new URLSearchParams(pagingQuery(paging));
  prefixes.forEach((prefix) => query.append("prefix", prefix));
  const list = usePagedList<Page<AuditEntry>>(`/admin/audit?${query}`, paging, setParams, PAGE_DEFAULTS);
  const page = list.data;
  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="flex flex-col gap-4">
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      <div className="border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">{text.audit.at}</TableHead>
              <TableHead>{text.audit.actor}</TableHead>
              <TableHead>{text.audit.action}</TableHead>
              <TableHead className="pr-5">{text.audit.target}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && page && "opacity-60")}>
            {!page && !list.error && <SkeletonRows columns={COLUMNS} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={text.audit.empty} />}
            {page?.items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="pl-5 text-sm text-muted-foreground tabular-nums">{dateFormat.format(new Date(entry.at))}</TableCell>
                <TableCell className="text-sm">{entry.actorEmail ?? (entry.actorId ? String(entry.actorId).slice(0, 8) : "—")}</TableCell>
                <TableCell className="font-mono text-xs">{entry.action}</TableCell>
                <TableCell className="pr-5 text-sm text-muted-foreground">{entry.target ?? ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {page && <UrlTablePagination locale={locale} paging={paging} shown={page.items.length} total={page.total} setParams={setParams} defaults={PAGE_DEFAULTS} />}
    </div>
  );
}
