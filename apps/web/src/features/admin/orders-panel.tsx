"use client";

import { Check, Download, Mail, X } from "lucide-react";
import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type InboxItem, type InboxPage, type PaymentOrder, type ProRequest } from "@/features/api/client";
import { LIFETIME_PLAN } from "@/features/pro/types";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { useAdminSummary } from "./admin-summary";
import { lacksBankFeed } from "./confirm-order";
import { ORDER_KINDS, ORDER_TABS, ORDERS_DEFAULTS, inboxPath, readOrdersView, statusesFor, type OrderKind, type OrderStatusFilter } from "./admin-filters";
import { EmptyRow, FilterSelect, SegmentedTabs, SkeletonRows, ToolbarSearch, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { formatVnd } from "./pro-format";
import { findRow, readRowParam, rowParam } from "./order-detail-format";
import { OrderDetailSheet, StatusBadge } from "./order-detail-sheet";
import { browsingNote, intentStageLabel, nudgeState, orderStatusView, ordersCsv, ordersSummary, orderTabCounts, reminderNote, showsIntent } from "./order-status";
import { isRowOpenClick } from "./person-detail-format";
import { ApproveDialog, CancelOrderDialog, ConfirmOrderDialog, RejectDialog } from "./pro-panel";
import { proStrings } from "./pro-strings";
import { canManagePro, has, type Actor } from "./rbac";
import { errorMessage } from "./use-resource";
import { UnmatchedTransfers } from "./transfers-panel";
import { usePagedList } from "./use-paged-list";

const COLUMNS = 8;

const TEXT = {
  vi: {
    search: "Tìm mã đơn hoặc email",
    status: "Trạng thái",
    kind: "Loại",
    kinds: { all: "Tất cả", order: "Đơn thanh toán", request: "Yêu cầu Pro" } satisfies Record<OrderKind, string>,
    action: "Cần xử lý",
    all: "Tất cả",
    columns: { code: "Mã", buyer: "Người mua", plan: "Gói", amount: "Số tiền", status: "Trạng thái", stage: "Đã tới bước", created: "Tạo lúc" },
    request: "Yêu cầu Pro",
    freePro: "Pro miễn phí",
    summary: (total: string, pinned: number) => (pinned ? `${total} dòng · ${pinned} cần xử lý được ghim lên đầu` : `${total} dòng · mới nhất trước`),
    empty: "Không có đơn hay yêu cầu nào khớp bộ lọc.",
    cancel: "Huỷ",
    confirmed: "Đã xác nhận đơn.",
    nudge: "Nhắc đơn",
    nudgeHint: "Gửi một email nhắc người mua chuyển khoản nốt (mỗi đơn một lần).",
    nudged: (at: string) => `Đã nhắc lúc ${at}`,
    nudgeSent: (code: string) => `Đã gửi email nhắc đơn ${code}.`,
    rowLabel: (what: string, who: string) => `Mở chi tiết ${what} của ${who}`,
    showNoise: "Hiện đơn đã thay / hết hạn",
    showNoiseHint: "Đơn bị thay khi người mua đổi gói hoặc nhập mã, và đơn hết hạn: không cần xử lý nên mặc định ẩn.",
    tabs: { all: "Tất cả", action: "Cần xử lý", CONFIRMED: "Đã trả", PENDING: "Đang chờ" },
    tabsLabel: "Nhóm đơn",
    dates: "Ngày tạo",
    csv: "Xuất CSV",
    csvFailed: "Chưa xuất được CSV.",
    unmatched: (count: string) => `${count} giao dịch chưa khớp đơn nào, xem ở tab Cần xử lý.`,
  },
  en: {
    search: "Search order code or email",
    status: "Status",
    kind: "Type",
    kinds: { all: "All", order: "Payment orders", request: "Pro requests" } satisfies Record<OrderKind, string>,
    action: "Needs action",
    all: "All",
    columns: { code: "Code", buyer: "Buyer", plan: "Plan", amount: "Amount", status: "Status", stage: "Furthest step", created: "Created" },
    request: "Pro request",
    freePro: "Free Pro",
    summary: (total: string, pinned: number) => (pinned ? `${total} rows · ${pinned} needing action pinned on top` : `${total} rows · newest first`),
    empty: "No order or request matches these filters.",
    cancel: "Cancel",
    confirmed: "Order confirmed.",
    nudge: "Nudge",
    nudgeHint: "Send the buyer one email asking them to finish the transfer (once per order).",
    nudged: (at: string) => `Nudged at ${at}`,
    nudgeSent: (code: string) => `Nudge email sent for order ${code}.`,
    rowLabel: (what: string, who: string) => `Open details of ${what} by ${who}`,
    showNoise: "Show replaced / expired orders",
    showNoiseHint: "Orders replaced when the buyer switched plan or applied a code, and expired ones, need no action, so they are hidden by default.",
    tabs: { all: "All", action: "Needs action", CONFIRMED: "Paid", PENDING: "Waiting" },
    tabsLabel: "Order groups",
    dates: "Created",
    csv: "Export CSV",
    csvFailed: "Could not export the CSV.",
    unmatched: (count: string) => `${count} transfers match no order; see Needs action.`,
  },
} satisfies Record<Locale, unknown>;

type Dialog = { kind: "approve" | "reject"; request: ProRequest } | { kind: "cancel" | "confirm"; order: PaymentOrder };

// Bảng Đơn hàng (06/12/2026, phương án A): mọi đơn thanh toán và yêu cầu Pro trong một bảng (GET /api/admin/pro/inbox),
// mặc định Tất cả, mới nhất trước; dòng cần xử lý (đơn báo đã chuyển, yêu cầu chờ duyệt) luôn ghim đầu, nút làm ngay trên
// dòng. Nền hổ phách chỉ cho yêu cầu Pro: đơn báo đã chuyển chỉ giữ nhãn (08/12/2026, "Báo đã chuyển" chưa chắc có tiền),
// kèm "SePay: chưa có tiền" khi đơn chưa có provider_ref; Xác nhận mở hộp bắt gõ mã giao dịch ngân hàng. Lọc ?kind= (đơn / yêu cầu), ?status= (cả "action"), ?q= (mã đơn hoặc email), tất cả trong URL.
// Phân trang như bảng Người dùng (‹ 1 2 3 ›, ?page=&size=, mặc định 50 dòng). Quyền members.approve; luật hạng chép từ API để tắt nút vô dụng.
// Bấm dòng (Enter / Space khi dòng có focus) mở ngăn chi tiết (?row=order-<id> | request-<id>); nút trên dòng không mở ngăn.
// 08/12/2026: mặc định ẩn đơn bị thay (đổi gói / nhập mã) và đơn hết hạn, ô "Hiện đơn đã thay / hết hạn" (?noise=1) để xem;
// đơn chờ chuyển ghi giờ hết hạn (nhạt), đơn bị thay ghi "Đã thay"; dòng tóm tắt trên bảng chỉ đếm đơn thật.
export function OrdersPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = TEXT[locale];
  const pro = proStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readOrdersView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const summary = useAdminSummary();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const list = usePagedList<InboxPage>(inboxPath(view), view.paging, setParams, ORDERS_DEFAULTS);

  // Sau một thao tác: tải lại bảng và số việc đang chờ ở sidebar.
  const reload = () => {
    list.reload();
    summary.reload();
  };

  // Xác nhận mở hộp (mã giao dịch ngân hàng bắt buộc), không còn window.confirm một cú bấm.
  const confirm = (order: PaymentOrder) => setDialog({ kind: "confirm", order });

  const shown = list.data;
  const isLoading = list.isLoading;
  const setFilter = (change: Record<string, string>) => setParams({ ...change, row: null, page: null }, "push", ORDERS_DEFAULTS);
  const selectedRef = readRowParam(params);
  const selected = findRow(shown?.items, selectedRef);
  const open = (item: InboxItem) => setParams({ row: rowParam(item) }, "push");
  const permission = (item: InboxItem) => {
    const user = item.kind === "ORDER" ? item.order.user : item.request.user;
    const allowed = canManagePro(actor, user);
    return { allowed, reason: allowed ? undefined : user.id === actor.id ? pro.self : pro.noRight };
  };
  // Đơn đang chờ chuyển khoản: nút "Nhắc đơn" (một email, mỗi đơn một lần), không cần ghim.
  const nudgeOf = (item: InboxItem, className?: string) => item.kind === "ORDER" && item.order.status === "PENDING" && <NudgeAction order={item.order} locale={locale} className={className} labels={t} onDone={reload} />;
  const actionsOf = (item: InboxItem, className?: string) => <ItemActions item={item} className={className} {...permission(item)} labels={{ confirm: pro.confirmShort, cancel: t.cancel, approve: pro.approve, reject: pro.reject }} onConfirm={confirm} onDialog={setDialog} />;
  // Đổi loại thì bỏ trạng thái không có ở loại mới (Đã duyệt không có ở đơn thanh toán).
  const setKind = (kind: string) => setFilter({ kind, ...(statusesFor(kind as OrderKind).includes(view.status) ? {} : { status: "all" }) });
  const statusLabel = (status: OrderStatusFilter) => (status === "all" ? t.all : status === "action" ? t.action : status in pro.orderStatus ? pro.orderStatus[status as keyof typeof pro.orderStatus] : pro.requestStatus[status as keyof typeof pro.requestStatus]);
  const hasFilters = view.kind !== "all" || view.status !== "all" || view.noise || Boolean(view.query.trim() || view.from || view.to);
  const counts = orderTabCounts(shown?.summary);
  // CSV: mọi dòng đơn của bộ lọc đang xem (tối đa 1000 dòng một lần, như "Tất cả" của phân trang), không chỉ trang này.
  const exportCsv = async () => {
    try {
      const page = await api<InboxPage>(inboxPath({ ...view, paging: { size: "all", page: 1 } }));
      const orders = page.items.flatMap((item) => (item.kind === "ORDER" ? [item.order] : []));
      const url = URL.createObjectURL(new Blob([ordersCsv(orders)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `don-hang-${view.from || "all"}-${view.to || "now"}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error(t.csvFailed);
    }
  };
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-full overflow-x-auto">
        <SegmentedTabs label={t.tabsLabel} value={view.status} onChange={(status) => setFilter({ status })} options={ORDER_TABS.map((tab) => ({ value: tab, label: t.tabs[tab], count: counts[tab] }))} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-orders-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={statusesFor(view.kind).map((status) => ({ value: status, label: statusLabel(status) }))} />
        <FilterSelect label={t.kind} value={view.kind} onChange={setKind} options={ORDER_KINDS.map((kind) => ({ value: kind, label: t.kinds[kind] }))} />
        <label title={t.showNoiseHint} className="flex min-h-9 cursor-pointer items-center gap-2 px-1 text-ui text-foreground">
          <Checkbox checked={view.noise} onCheckedChange={(value) => setFilter({ noise: value === true ? "1" : "" })} />
          {t.showNoise}
        </label>
        <DateRangePicker locale={locale} aria-label={t.dates} placeholder={t.dates} from={view.from} to={view.to} onChange={({ from, to }) => setFilter({ from, to })} className="h-9 w-auto min-w-[11rem] max-w-full md:h-9" />
        <Button variant="outline" size="sm" className="h-9" onClick={() => void exportCsv()}>
          <Download aria-hidden />
          {t.csv}
        </Button>
        {shown && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.summary(number.format(shown.total), shown.pinned)}</span>}
      </div>

      {shown?.summary && (view.kind !== "request") && (
        <p className="text-ui font-medium text-foreground tabular-nums">
          {ordersSummary(shown.summary, locale, (value) => number.format(value))}
          {browsingNote(shown.summary, locale, (value) => number.format(value)) && <span className="ml-1.5 font-normal text-muted-foreground">{browsingNote(shown.summary, locale, (value) => number.format(value))}</span>}
        </p>
      )}
      {shown?.summary && view.kind !== "request" && reminderNote(shown.summary, locale) && <p className="text-meta text-muted-foreground tabular-nums">{reminderNote(shown.summary, locale, (value) => number.format(value))}</p>}

      {view.status === "action" ? <UnmatchedTransfers locale={locale} onChanged={reload} /> : (shown?.summary?.unmatched ?? 0) > 0 && (
        <button type="button" onClick={() => setFilter({ status: "action" })} className="w-fit cursor-pointer text-left text-ui font-medium text-warning underline-offset-4 hover:underline">
          {t.unmatched(number.format(shown?.summary?.unmatched ?? 0))}
        </button>
      )}

      {list.error && <LoadError locale={locale} message={list.error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[64rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.columns.code}</TableHead>
              <TableHead>{t.columns.buyer}</TableHead>
              <TableHead>{t.columns.plan}</TableHead>
              <TableHead className="text-right">{t.columns.amount}</TableHead>
              <TableHead>{t.columns.status}</TableHead>
              <TableHead>{t.columns.stage}</TableHead>
              <TableHead>{t.columns.created}</TableHead>
              <TableHead className="pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={COLUMNS} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} onClear={hasFilters ? () => (search.inputProps.onClear(), setParams({ kind: null, status: null, q: null, noise: null, from: null, to: null, page: null }, "push")) : undefined} />}
            {shown?.items.map((item) => {
              const user = item.kind === "ORDER" ? item.order.user : item.request.user;
              const isSelected = item === selected;
              const onOpen = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open(item);
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open(item);
              };
              return (
                <TableRow
                  key={`${item.kind}-${item.kind === "ORDER" ? item.order.id : item.request.id}`}
                  data-order-row
                  tabIndex={0}
                  aria-label={t.rowLabel(item.kind === "ORDER" ? item.order.code : t.request, user.name || user.email)}
                  aria-selected={isSelected}
                  className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", item.pinned && item.kind === "REQUEST" && "bg-warning-bg/40 hover:bg-warning-bg/60", isSelected && "bg-primary-light hover:bg-primary-light")}
                  onClick={onOpen}
                  onKeyDown={onKey}
                >
                  {item.kind === "ORDER" ? (
                    <>
                      <TableCell className="py-3 pl-4 font-mono text-meta font-semibold tracking-wide">{item.order.code}</TableCell>
                      <TableCell className="max-w-56">
                        <Buyer name={item.order.user.name} email={item.order.user.email} />
                      </TableCell>
                      <TableCell className="text-ui whitespace-nowrap text-muted-foreground">
                        {item.order.plan} · {item.order.tier === "COURSE" ? pro.courseTier : item.order.tier === "COMBO" ? pro.comboTier(item.order.months) : item.order.tier === "NOTEBOOK" ? pro.notebookTier : item.order.plan === LIFETIME_PLAN ? pro.lifetime : (item.order.days ?? 0) > 0 ? pro.days(item.order.days!) : pro.months(item.order.months)}
                        {item.order.promo && <span className="ml-1 text-primary">· {pro.promo}</span>}
                        {item.order.tier === "MAX" && <span className="ml-1 font-semibold text-primary">· {pro.maxTier}</span>}
                      </TableCell>
                      <TableCell className="text-right text-ui font-semibold whitespace-nowrap tabular-nums">
                        {formatVnd(item.order.amountVnd)}
                        {(item.order.creditVnd ?? 0) > 0 && <span className="block text-meta font-normal text-muted-foreground">{pro.creditOff(formatVnd(item.order.creditVnd!))}</span>}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <OrderStatusBadge order={item.order} locale={locale} isAction={item.pinned} />
                          {item.order.status === "PAID_CLAIMED" && lacksBankFeed(item.order) && <span className="text-meta whitespace-nowrap text-muted-foreground">{pro.noFeed}</span>}
                        </div>
                      </TableCell>
                      <TableCell className={cn("text-ui whitespace-nowrap", showsIntent(item.order.intentStage) ? "font-medium text-foreground" : "text-muted-foreground")}>{intentStageLabel(item.order.intentStage, locale) || "—"}</TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="py-3 pl-4 text-meta font-semibold whitespace-nowrap text-muted-foreground">{t.request}</TableCell>
                      <TableCell className="max-w-56">
                        <Buyer name={item.request.user.name} email={item.request.user.email} />
                      </TableCell>
                      <TableCell className="max-w-64 text-ui text-muted-foreground">
                        <span className="block truncate" title={item.request.goal ?? undefined}>{item.request.goal || t.freePro}</span>
                      </TableCell>
                      <TableCell className="text-right text-ui text-muted-foreground">—</TableCell>
                      <TableCell>
                        <StatusBadge status={item.request.status} label={pro.requestStatus[item.request.status]} isAction={item.pinned} />
                      </TableCell>
                      <TableCell className="text-ui text-muted-foreground">—</TableCell>
                    </>
                  )}
                  <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(item.kind === "ORDER" ? item.order.createdAt : item.request.createdAt))}</TableCell>
                  <TableCell className="pr-4">{item.pinned ? actionsOf(item) : nudgeOf(item)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={ORDERS_DEFAULTS} />}

      <OrderDetailSheet
        locale={locale}
        item={selected}
        canOpenPerson={has(actor, "users.read")}
        actions={
          selected?.pinned ? (
            <div className="flex flex-col gap-2">
              {actionsOf(selected, "justify-start")}
              {permission(selected).reason && <p className="text-meta text-muted-foreground">{permission(selected).reason}</p>}
            </div>
          ) : (
            selected && nudgeOf(selected, "items-start")
          )
        }
        onClose={() => setParams({ row: null }, "replace")}
      />

      {dialog?.kind === "approve" && <ApproveDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={reload} />}
      {dialog?.kind === "reject" && <RejectDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={reload} />}
      {dialog?.kind === "confirm" && <ConfirmOrderDialog locale={locale} order={dialog.order} onClose={() => setDialog(null)} onDone={() => (toast.success(t.confirmed), reload())} />}
      {dialog?.kind === "cancel" && <CancelOrderDialog locale={locale} order={dialog.order} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}

function OrderStatusBadge({ order, locale, isAction }: { order: PaymentOrder; locale: Locale; isAction: boolean }) {
  const view = orderStatusView(order, locale);
  return <StatusBadge status={order.status} label={view.label} isAction={isAction} isMuted={view.muted} hint={view.hint} />;
}

function Buyer({ name, email }: { name?: string; email: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-ui font-medium text-foreground" title={name ?? email}>{name ?? email}</p>
      {name && <p className="truncate text-meta text-muted-foreground" title={email}>{email}</p>}
    </div>
  );
}

// "Nhắc đơn" (10/12/2026): POST /admin/pro/orders/{code}/nudge gửi một email cho người mua đơn PENDING; đã nhắc thì nút tắt
// và ghi "Đã nhắc lúc …". 11/12/2026: chỉ bật khi người mua đã chép nội dung CK (hoặc báo đã chuyển), vì trang thanh toán tự tạo
// đơn khi mở; chưa thì nút tắt kèm lý do ("Chỉ mở trang…" / "Mới xem QR…"). Chặn click nổi lên dòng như ItemActions.
function NudgeAction({ order, locale, className, labels, onDone }: { order: PaymentOrder; locale: Locale; className?: string; labels: { nudge: string; nudgeHint: string; nudged: (at: string) => string; nudgeSent: (code: string) => string }; onDone: () => void }) {
  const [isBusy, setBusy] = useState(false);
  const [nudgedAt, setNudgedAt] = useState(order.nudgedAt ?? null);
  const at = nudgedAt ?? order.nudgedAt ?? null;
  const state = nudgeState({ nudgedAt: at, intentStage: order.intentStage }, locale);
  const send = async () => {
    setBusy(true);
    try {
      const updated = await api<PaymentOrder>(`/admin/pro/orders/${order.code}/nudge`, { method: "POST" });
      setNudgedAt(updated.nudgedAt ?? new Date().toISOString());
      toast.success(labels.nudgeSent(order.code));
      onDone();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cn("flex flex-col items-end gap-1", className)} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      <Button size="sm" variant="outline" disabled={isBusy || !state.enabled} title={at ? undefined : (state.reason ?? labels.nudgeHint)} onClick={send}>
        <Mail aria-hidden />
        {labels.nudge}
      </Button>
      {at && <span className="text-meta whitespace-nowrap text-muted-foreground tabular-nums">{labels.nudged(nudgedTime(at, locale))}</span>}
    </div>
  );
}

const nudgedTime = (at: string, locale: Locale) => new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(at));

// Nút xử lý của một dòng cần xử lý (trên bảng và trong ngăn chi tiết). Chặn click / phím nổi lên dòng để không mở ngăn.
function ItemActions({ item, allowed, reason, labels, className, onConfirm, onDialog }: { item: InboxItem; className?: string; allowed: boolean; reason?: string; labels: { confirm: string; cancel: string; approve: string; reject: string }; onConfirm: (order: PaymentOrder) => void; onDialog: (dialog: Dialog) => void }) {
  return (
    <div className={cn("flex justify-end gap-2", className)} title={reason} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      {item.kind === "ORDER" ? (
        <>
          <Button size="sm" disabled={!allowed} onClick={() => onConfirm(item.order)}>
            <Check aria-hidden />
            {labels.confirm}
          </Button>
          <Button size="sm" variant="outline" disabled={!allowed} onClick={() => onDialog({ kind: "cancel", order: item.order })}>
            {labels.cancel}
          </Button>
        </>
      ) : (
        <>
          <Button size="sm" disabled={!allowed} onClick={() => onDialog({ kind: "approve", request: item.request })}>
            <Check aria-hidden />
            {labels.approve}
          </Button>
          <Button size="sm" variant="outline" disabled={!allowed} onClick={() => onDialog({ kind: "reject", request: item.request })}>
            <X aria-hidden />
            {labels.reject}
          </Button>
        </>
      )}
    </div>
  );
}
