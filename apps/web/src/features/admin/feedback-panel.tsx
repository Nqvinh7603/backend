"use client";

import { Bug, ImageIcon, Lightbulb, Loader2, UsersRound, type LucideIcon } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { useAdminSummary } from "./admin-summary";
import { EmptyRow, FilterSelect, SkeletonRows, ToolbarSearch, UrlTablePagination } from "./data-table";
import { excerpt, FEEDBACK_DEFAULTS, feedbackPath, hasFeedbackFilters, readFeedbackView, readReportParam, REPORT_KINDS, REPORT_STATUSES, type BugReport, type BugReportPage, type ReportKind, type ReportStatus } from "./feedback-admin";
import { LoadError } from "./list-states";
import { isRowOpenClick } from "./person-detail-format";
import { Row, Section } from "./person-detail-sheet";
import { usePagedList } from "./use-paged-list";
import { errorMessage } from "./use-resource";

const COLUMNS = 5;
const KIND_ICONS: Record<ReportKind, LucideIcon> = { FEEDBACK: Lightbulb, BUG: Bug, MENTOR: UsersRound };

const TEXT = {
  vi: {
    search: "Tìm nội dung, email hoặc trang",
    all: "Tất cả",
    status: "Trạng thái",
    kind: "Loại",
    statuses: { NEW: "Mới", IN_PROGRESS: "Đang xử lý", FIXED: "Đã xong", IGNORED: "Bỏ qua" } satisfies Record<ReportStatus, string>,
    kinds: { FEEDBACK: "Góp ý", BUG: "Báo lỗi", MENTOR: "Mentor 1:1" } satisfies Record<ReportKind, string>,
    count: (n: string) => `${n} báo cáo · mới nhất trước`,
    content: "Nội dung",
    sender: "Người gửi",
    page: "Trang",
    sent: "Gửi lúc",
    guest: "Khách",
    empty: "Chưa có gì ở đây.",
    rowLabel: (id: number) => `Mở báo cáo #${id}`,
    sheetTitle: "Báo cáo",
    message: "Nội dung",
    steps: "Cách tái hiện / Link trang",
    mentorSteps: "Thời gian và cách liên hệ",
    expected: "Mong đợi",
    context: "Ngữ cảnh",
    email: "Email trả lời",
    account: "Tài khoản",
    locale: "Ngôn ngữ",
    viewport: "Khung nhìn",
    agent: "Trình duyệt",
    version: "Phiên bản",
    errors: "Lỗi console gần nhất",
    noErrors: "Không có",
    screenshot: "Ảnh chụp",
    triage: "Xử lý",
    note: "Ghi chú (chỉ quản trị thấy)",
    save: "Lưu",
    saved: "Đã lưu trạng thái báo cáo.",
    handled: (when: string) => `Cập nhật lần cuối ${when}`,
  },
  en: {
    search: "Search message, email or page",
    all: "All",
    status: "Status",
    kind: "Kind",
    statuses: { NEW: "New", IN_PROGRESS: "In progress", FIXED: "Done", IGNORED: "Ignored" } satisfies Record<ReportStatus, string>,
    kinds: { FEEDBACK: "Feedback", BUG: "Bug", MENTOR: "Mentor 1:1" } satisfies Record<ReportKind, string>,
    count: (n: string) => `${n} reports · newest first`,
    content: "Message",
    sender: "Sender",
    page: "Page",
    sent: "Sent",
    guest: "Guest",
    empty: "Nothing here yet.",
    rowLabel: (id: number) => `Open report #${id}`,
    sheetTitle: "Report",
    message: "Message",
    steps: "Steps / page link",
    mentorSteps: "Timing and contact",
    expected: "Expected",
    context: "Context",
    email: "Reply email",
    account: "Account",
    locale: "Language",
    viewport: "Viewport",
    agent: "Browser",
    version: "Version",
    errors: "Recent console errors",
    noErrors: "None",
    screenshot: "Screenshot",
    triage: "Triage",
    note: "Note (admins only)",
    save: "Save",
    saved: "Report status saved.",
    handled: (when: string) => `Last updated ${when}`,
  },
};

type Text = (typeof TEXT)["vi"];

// Bảng Góp ý & báo lỗi như bảng Người dùng: lọc trong URL (?q=, ?status=, ?kind=), ‹ 1 2 3 › (?page=&size=), bấm dòng mở
// ngăn chi tiết (?report=<id>) có ảnh chụp, ngữ cảnh, đổi trạng thái + ghi chú (API ghi nhật ký bug_report.update).
export function FeedbackPanel({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [params, setParams] = useUrlParams();
  const view = readFeedbackView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const list = usePagedList<BugReportPage>(feedbackPath(view), view.paging, setParams, FEEDBACK_DEFAULTS);
  const selectedId = readReportParam(params);
  const { reload: reloadSummary } = useAdminSummary();
  const setFilter = (change: Record<string, string>) => setParams({ ...change, report: null, page: null }, "push", FEEDBACK_DEFAULTS);
  const open = (row: BugReport) => setParams({ report: String(row.id) }, "push");
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const clear = () => {
    search.inputProps.onClear();
    setParams({ q: null, status: null, kind: null, page: null, report: null }, "push");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-feedback-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={[{ value: "all", label: t.all }, ...REPORT_STATUSES.map((value) => ({ value, label: t.statuses[value] }))]} />
        <FilterSelect label={t.kind} value={view.kind} onChange={(kind) => setFilter({ kind })} options={[{ value: "all", label: t.all }, ...REPORT_KINDS.map((value) => ({ value, label: t.kinds[value] }))]} />
        {shown && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.count(number.format(shown.total))}</span>}
      </div>

      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}

      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.content}</TableHead>
              <TableHead>{t.status}</TableHead>
              <TableHead>{t.sender}</TableHead>
              <TableHead>{t.page}</TableHead>
              <TableHead className="pr-4">{t.sent}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={COLUMNS} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} onClear={hasFeedbackFilters(view) ? clear : undefined} />}
            {shown?.items.map((row) => {
              const isSelected = row.id === selectedId;
              const onClick = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open(row);
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open(row);
              };
              const KindIcon = KIND_ICONS[row.kind];
              return (
                <TableRow key={row.id} data-report-row tabIndex={0} aria-selected={isSelected} aria-label={t.rowLabel(row.id)} className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", isSelected && "bg-primary-light hover:bg-primary-light")} onClick={onClick} onKeyDown={onKey}>
                  <TableCell className="max-w-[28rem] py-3 pl-4">
                    <p className="flex items-center gap-2 text-ui text-foreground">
                      <KindIcon className="size-4 shrink-0 text-muted-foreground" aria-label={t.kinds[row.kind]} />
                      <span className="truncate">{excerpt(row.message)}</span>
                      {row.hasScreenshot && <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label={t.screenshot} />}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusDot status={row.status} label={t.statuses[row.status]} />
                  </TableCell>
                  <TableCell className="max-w-52">
                    <p className="truncate text-ui text-foreground">{row.userName || row.email || row.userEmail || t.guest}</p>
                    {(row.email || row.userEmail) && row.userName && <p className="truncate text-meta text-muted-foreground">{row.email || row.userEmail}</p>}
                  </TableCell>
                  <TableCell className="max-w-56 truncate font-mono text-meta text-muted-foreground" title={row.pageUrl ?? undefined}>
                    {row.pageUrl ?? "—"}
                  </TableCell>
                  <TableCell className="pr-4 text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(row.createdAt))}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={FEEDBACK_DEFAULTS} />}

      <ReportSheet
        locale={locale}
        t={t}
        reportId={selectedId}
        onClose={() => setParams({ report: null }, "replace")}
        onSaved={(saved) => {
          list.setData((current) => (current ? { ...current, items: current.items.map((item) => (item.id === saved.id ? saved : item)) } : current));
          reloadSummary();
        }}
      />
    </div>
  );
}

function StatusDot({ status, label }: { status: ReportStatus; label: string }) {
  const color = status === "NEW" ? "bg-primary" : status === "IN_PROGRESS" ? "bg-warning" : status === "FIXED" ? "bg-success" : "bg-muted-foreground/50";
  return (
    <span className="inline-flex items-center gap-2 text-ui whitespace-nowrap text-foreground">
      <span className={cn("size-2 rounded-full", color)} aria-hidden="true" />
      {label}
    </span>
  );
}

function ReportSheet({ locale, t, reportId, onClose, onSaved }: { locale: Locale; t: Text; reportId: number | null; onClose: () => void; onSaved: (report: BugReport) => void }) {
  const [loaded, setLoaded] = useState<{ id: number; data?: BugReport; error?: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (reportId === null) return;
    let isCancelled = false;
    api<BugReport>(`/admin/bug-reports/${reportId}`).then(
      (data) => !isCancelled && setLoaded({ id: reportId, data }),
      (cause: unknown) => !isCancelled && setLoaded({ id: reportId, error: errorMessage(cause) }),
    );
    return () => {
      isCancelled = true;
    };
  }, [reportId, version]);

  const current = loaded && loaded.id === reportId ? loaded : null;
  const report = current?.data;
  return (
    <Sheet open={reportId !== null} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[32rem]"
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-report-row]")) event.preventDefault();
        }}
      >
        <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
          <SheetTitle className="text-item">
            {t.sheetTitle} {reportId !== null && `#${reportId}`}
          </SheetTitle>
          <SheetDescription className="text-meta">{report ? `${t.kinds[report.kind]} · ${new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(report.createdAt))}` : t.sheetTitle}</SheetDescription>
        </div>
        <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
          {current?.error && <LoadError locale={locale} message={current.error} onRetry={() => setVersion((value) => value + 1)} />}
          {!current && (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-24 w-full" />
            </div>
          )}
          {report && (
            <ReportBody
              key={report.id}
              locale={locale}
              t={t}
              report={report}
              onSaved={(saved) => {
                setLoaded({ id: saved.id, data: saved });
                onSaved(saved);
              }}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ReportBody({ locale, t, report, onSaved }: { locale: Locale; t: Text; report: BugReport; onSaved: (report: BugReport) => void }) {
  const [status, setStatus] = useState<ReportStatus>(report.status);
  const [note, setNote] = useState(report.adminNote ?? "");
  const [isSaving, setSaving] = useState(false);
  const isDirty = status !== report.status || note !== (report.adminNote ?? "");

  async function save() {
    setSaving(true);
    try {
      const saved = await api<BugReport>(`/admin/bug-reports/${report.id}`, { method: "PATCH", body: { status, note } });
      onSaved(saved);
      toast.success(t.saved);
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Section title={t.message}>
        <p className="text-desc whitespace-pre-wrap text-foreground">{report.message}</p>
        {report.steps && (
          <div>
            <p className="text-label text-muted-foreground">{report.kind === "MENTOR" ? t.mentorSteps : t.steps}</p>
            <p className="mt-1 text-desc whitespace-pre-wrap text-foreground">{report.steps}</p>
          </div>
        )}
        {report.expected && (
          <div>
            <p className="text-label text-muted-foreground">{t.expected}</p>
            <p className="mt-1 text-desc whitespace-pre-wrap text-foreground">{report.expected}</p>
          </div>
        )}
      </Section>

      {report.hasScreenshot && (
        <Section title={t.screenshot}>
          <a href={`/api/admin/bug-reports/${report.id}/screenshot`} target="_blank" rel="noopener noreferrer" className="block border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh chỉ quản trị đọc được, qua phiên đăng nhập (không qua next/image) */}
            <img src={`/api/admin/bug-reports/${report.id}/screenshot`} alt={t.screenshot} className="max-h-72 w-full object-contain" />
          </a>
        </Section>
      )}

      <Section title={t.triage}>
        <div role="radiogroup" aria-label={t.status} className="grid grid-cols-2 border border-border sm:grid-cols-4">
          {REPORT_STATUSES.map((value) => (
            <button key={value} type="button" role="radio" aria-checked={status === value} onClick={() => setStatus(value)} className={cn("h-9 cursor-pointer text-ui transition-colors", status === value ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
              {t.statuses[value]}
            </button>
          ))}
        </div>
        <label className="text-meta text-muted-foreground" htmlFor={`report-note-${report.id}`}>
          {t.note}
        </label>
        <Textarea id={`report-note-${report.id}`} rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-meta text-muted-foreground">{report.handledAt ? t.handled(new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(report.handledAt))) : ""}</span>
          <Button size="sm" disabled={!isDirty || isSaving} onClick={save}>
            {isSaving && <Loader2 className="animate-spin motion-reduce:animate-none" />}
            {t.save}
          </Button>
        </div>
      </Section>

      <Section title={t.context}>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-desc">
          <Row label={t.email}>
            {report.email ? (
              <a href={`mailto:${report.email}`} className="font-semibold text-primary wrap-anywhere hover:underline">
                {report.email}
              </a>
            ) : (
              "—"
            )}
          </Row>
          <Row label={t.account}>{report.userId ? `${report.userName ?? ""} ${report.userEmail ? `<${report.userEmail}>` : ""} #${report.userId}`.trim() : t.guest}</Row>
          <Row label={t.page}>
            <span className="font-mono text-meta">{report.pageUrl ?? "—"}</span>
          </Row>
          <Row label={t.locale}>{report.locale ?? "—"}</Row>
          <Row label={t.viewport}>{report.viewport ?? "—"}</Row>
          <Row label={t.agent}>
            <span className="text-meta">{report.userAgent ?? "—"}</span>
          </Row>
          {report.appVersion && <Row label={t.version}>{report.appVersion}</Row>}
        </dl>
        <div>
          <p className="text-label text-muted-foreground">{t.errors}</p>
          {report.consoleErrors.length ? (
            <ul className="mt-1 flex flex-col gap-1 font-mono text-meta text-foreground">
              {report.consoleErrors.map((line, index) => (
                <li key={index} className="break-words border-l border-border pl-2">
                  {line}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-desc text-muted-foreground">{t.noErrors}</p>
          )}
        </div>
      </Section>
    </>
  );
}
