"use client";

import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterSelect, SkeletonRows, TablePagination } from "./data-table";
import { LOG_DEFAULTS, LOG_STATUSES, LOG_TYPES, logRequest, readLogView, typeOfKind, type MailLogEntry, type MailLogPage, type MailStatus } from "./email-format";
import { emailStrings, statusLabel, typeLabel, type EmailStrings } from "./email-strings";
import { LoadError } from "./list-states";
import { Row, Section } from "./person-detail-sheet";
import { isRowOpenClick } from "./person-detail-format";
import { formatDate } from "./pro-format";
import { pageCount } from "./table-state";
import { errorMessage, useResource } from "./use-resource";

const COLUMNS = 6;

// Nhật ký gửi (07/12/2026): mọi dòng của hộp thư đi trong 40 ngày, mới nhất trước. Lọc loại (?type=) và trạng thái (?status=),
// phân trang như bảng Người dùng (?page=&size=, "Hiển thị x–y / tổng"), dòng đang xem ?row=. Chủ site thấy đủ địa chỉ, vai trò khác thấy bản che (d***@gmail.com),
// không bao giờ hiện nội dung email.
export function MailLogPanel({ locale }: { locale: Locale }) {
  const text = emailStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readLogView(params);
  const request = logRequest(view).toString();
  const [page, setPage] = useState<MailLogPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const latest = useRef(0);
  const requestKey = `${request}#${version}`;
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    const id = ++latest.current;
    const key = `${request}#${version}`;
    api<MailLogPage>(`/admin/email/log?${request}`).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
        setLoadedKey(key);
        if (view.size !== "all" && result.total > 0 && view.page > pageCount(result.total, view.size)) setParams({ page: pageCount(result.total, view.size) }, "replace", LOG_DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [request, version, view.size, view.page, setParams]);

  const rowParam = Number(params.get("row"));
  const selectedId = Number.isInteger(rowParam) && rowParam > 0 ? rowParam : null;
  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null, row: null }, "push", LOG_DEFAULTS);
  const hasFilters = view.type !== "all" || view.status !== "all";
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label={text.log.type} value={view.type} onChange={(type) => setFilter({ type })} options={LOG_TYPES.map((type) => ({ value: type, label: typeLabel(text, type) }))} />
        <FilterSelect label={text.log.status} value={view.status} onChange={(status) => setFilter({ status })} options={LOG_STATUSES.map((status) => ({ value: status, label: statusLabel(text, status) }))} />
        {page && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{text.log.summary(number.format(page.total))}</span>}
      </div>

      {error && <LoadError locale={locale} message={error} onRetry={() => setVersion((value) => value + 1)} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[52rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{text.log.columns.type}</TableHead>
              <TableHead>{text.log.columns.recipient}</TableHead>
              <TableHead>{text.log.columns.subject}</TableHead>
              <TableHead>{text.log.columns.status}</TableHead>
              <TableHead className="text-right">{text.log.columns.attempts}</TableHead>
              <TableHead className="pr-4">{text.log.columns.time}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={COLUMNS} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={hasFilters ? text.log.empty : text.log.emptyAll} onClear={hasFilters ? () => setParams({ type: null, status: null, page: null, row: null }, "push", LOG_DEFAULTS) : undefined} />}
            {page?.items.map((entry) => {
              const onOpen = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && setParams({ row: entry.id }, "push");
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                setParams({ row: entry.id }, "push");
              };
              const kind = kindLabel(text, entry.kind);
              return (
                <TableRow
                  key={entry.id}
                  data-mail-row
                  tabIndex={0}
                  aria-label={text.log.rowLabel(kind, entry.recipient)}
                  aria-selected={entry.id === selectedId}
                  className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", entry.id === selectedId && "bg-primary-light hover:bg-primary-light")}
                  onClick={onOpen}
                  onKeyDown={onKey}
                >
                  <TableCell className="py-3 pl-4">
                    <p className="text-ui font-medium whitespace-nowrap text-foreground">{kind}</p>
                    <p className="text-meta whitespace-nowrap text-muted-foreground">{typeName(text, entry.kind)}</p>
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap text-nav-foreground">{entry.recipient}</TableCell>
                  <TableCell className="max-w-80">
                    <p className="truncate text-ui text-foreground" title={entry.subject}>{entry.subject}</p>
                    {entry.error && <p className="truncate text-meta text-destructive" title={entry.error}>{entry.error}</p>}
                  </TableCell>
                  <TableCell>
                    <MailStatusBadge status={entry.status} label={text.log.statuses[entry.status]} />
                  </TableCell>
                  <TableCell className="text-right text-ui text-muted-foreground tabular-nums">{entry.attempts}</TableCell>
                  <TableCell className="pr-4 text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(entry.sentAt ?? entry.createdAt))}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {page && page.total > 0 && <TablePagination locale={locale} page={view.page} size={view.size} shown={page.items.length} total={page.total} onPage={(next) => setParams({ page: next, row: null }, "push", LOG_DEFAULTS)} onSize={(next) => setParams({ size: next, page: null, row: null }, "push", LOG_DEFAULTS)} />}

      <MailDetailSheet locale={locale} text={text} id={selectedId} listed={page?.items.find((entry) => entry.id === selectedId)} onClose={() => setParams({ row: null }, "replace")} />
    </div>
  );
}

function kindLabel(text: EmailStrings, kind: string) {
  return text.kinds[kind] ?? kind;
}

function typeName(text: EmailStrings, kind: string) {
  const type = typeOfKind(kind);
  return type ? typeLabel(text, type) : kind;
}

// Ngăn chi tiết: tiêu đề, template, trạng thái, các mốc, lỗi đầy đủ (GET /log/{id}); không có nội dung email.
function MailDetailSheet({ locale, text, id, listed, onClose }: { locale: Locale; text: EmailStrings; id: number | null; listed?: MailLogEntry; onClose: () => void }) {
  const fetched = useResource<MailLogEntry>(id ? `/admin/email/log/${id}` : null);
  const entry = fetched.data?.id === id ? fetched.data : listed;
  const t = text.log.sheet;
  return (
    <Sheet open={id !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[25rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-mail-row], [role=dialog]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item">{id ? t.title(id) : ""}</SheetTitle>
          <SheetDescription className="text-meta">{entry ? `${kindLabel(text, entry.kind)}, ${formatDate(locale, entry.createdAt, true)}` : (fetched.error ?? "…")}</SheetDescription>
        </div>
        {entry && (
          <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
            <Section title={t.details}>
              <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
                <Row label={t.subject}>{entry.subject}</Row>
                <Row label={t.template}>{typeName(text, entry.kind)}</Row>
                <Row label={t.kind}>
                  <span className="font-mono text-meta">{entry.kind}</span>
                </Row>
                <Row label={t.recipient}>{entry.recipient}</Row>
                <Row label={t.status}>
                  <MailStatusBadge status={entry.status} label={text.log.statuses[entry.status]} />
                </Row>
                <Row label={t.attempts}>
                  <span className="tabular-nums">{entry.attempts}</span>
                </Row>
                <Row label={t.created}>
                  <span className="tabular-nums">{formatDate(locale, entry.createdAt, true)}</span>
                </Row>
                {entry.sentAt && (
                  <Row label={t.sent}>
                    <span className="tabular-nums">{formatDate(locale, entry.sentAt, true)}</span>
                  </Row>
                )}
                {entry.status === "PENDING" && entry.nextAttemptAt && (
                  <Row label={t.next}>
                    <span className="tabular-nums">{formatDate(locale, entry.nextAttemptAt, true)}</span>
                  </Row>
                )}
                {entry.campaignId && <Row label={t.campaign}>#{entry.campaignId}</Row>}
              </dl>
            </Section>
            <Section title={t.error}>
              {entry.error ? <p className="border border-border bg-muted/40 px-3 py-2 font-mono text-meta break-words text-destructive">{entry.error}</p> : <p className="text-ui text-muted-foreground">{t.noError}</p>}
            </Section>
            <p className="flex items-start gap-2 text-meta text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t.privacy}
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

// Đã gửi xanh, đang chờ xanh dương, lỗi đỏ nhạt: cùng khuôn nhãn trạng thái của ngăn Giới thiệu.
function MailStatusBadge({ status, label }: { status: MailStatus; label: string }) {
  const tone = status === "SENT" ? "bg-success-bg text-success" : status === "PENDING" ? "bg-primary-light text-primary" : "bg-destructive/10 text-destructive";
  return <span className={cn("inline-flex h-6 items-center px-2 text-meta font-medium whitespace-nowrap", tone)}>{label}</span>;
}
