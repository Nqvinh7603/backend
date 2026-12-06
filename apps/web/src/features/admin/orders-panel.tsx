"use client";

import { Check, LoaderCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type InboxItem, type InboxPage, type PaymentOrder, type ProRequest } from "@/features/api/client";
import { LIFETIME_PLAN } from "@/features/pro/types";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { useAdminSummary } from "./admin-summary";
import { ORDER_KINDS, ORDERS_DEFAULTS, inboxPath, readOrdersView, statusesFor, type OrderKind, type OrderStatusFilter } from "./admin-filters";
import { EmptyRow, FilterSelect, SkeletonRows, ToolbarSearch } from "./data-table";
import { LoadError } from "./list-states";
import { formatVnd } from "./pro-format";
import { ApproveDialog, CancelOrderDialog, RejectDialog } from "./pro-panel";
import { proStrings } from "./pro-strings";
import { canManagePro, type Actor } from "./rbac";
import { errorMessage } from "./use-resource";

const COLUMNS = 7;

const TEXT = {
  vi: {
    search: "Tìm mã đơn hoặc email",
    status: "Trạng thái",
    kind: "Loại",
    kinds: { all: "Tất cả", order: "Đơn thanh toán", request: "Yêu cầu Pro" } satisfies Record<OrderKind, string>,
    action: "Cần xử lý",
    all: "Tất cả",
    columns: { code: "Mã", buyer: "Người mua", plan: "Gói", amount: "Số tiền", status: "Trạng thái", created: "Tạo lúc" },
    request: "Yêu cầu Pro",
    freePro: "Pro miễn phí",
    summary: (total: string, pinned: number) => (pinned ? `${total} dòng · ${pinned} cần xử lý được ghim lên đầu` : `${total} dòng · mới nhất trước`),
    empty: "Không có đơn hay yêu cầu nào khớp bộ lọc.",
    cancel: "Huỷ",
    confirmed: "Đã xác nhận đơn.",
  },
  en: {
    search: "Search order code or email",
    status: "Status",
    kind: "Type",
    kinds: { all: "All", order: "Payment orders", request: "Pro requests" } satisfies Record<OrderKind, string>,
    action: "Needs action",
    all: "All",
    columns: { code: "Code", buyer: "Buyer", plan: "Plan", amount: "Amount", status: "Status", created: "Created" },
    request: "Pro request",
    freePro: "Free Pro",
    summary: (total: string, pinned: number) => (pinned ? `${total} rows · ${pinned} needing action pinned on top` : `${total} rows · newest first`),
    empty: "No order or request matches these filters.",
    cancel: "Cancel",
    confirmed: "Order confirmed.",
  },
} satisfies Record<Locale, unknown>;

type State = { key: string; items: InboxItem[]; next: string | null; total: number; pinned: number; error?: string };
type Dialog = { kind: "approve" | "reject"; request: ProRequest } | { kind: "cancel"; order: PaymentOrder };

// Bảng Đơn hàng (06/12/2026, phương án A): mọi đơn thanh toán và yêu cầu Pro trong một bảng (GET /api/admin/pro/inbox),
// mặc định Tất cả, mới nhất trước; dòng cần xử lý (đơn báo đã chuyển, yêu cầu chờ duyệt) luôn ghim đầu, nền hổ phách, nút
// làm ngay trên dòng. Lọc ?kind= (đơn / yêu cầu), ?status= (cả "action"), ?q= (mã đơn hoặc email), tất cả trong URL.
// 50 dòng một lần, "Tải thêm" đi tiếp theo con trỏ. Quyền members.approve; luật hạng chép từ API để tắt nút vô dụng.
export function OrdersPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = TEXT[locale];
  const pro = proStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readOrdersView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q }, mode));
  const summary = useAdminSummary();
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<State | null>(null);
  const [isMoreLoading, setMoreLoading] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const first = inboxPath(view, null);
  const key = `${first}#${version}`;
  const latest = useRef(key);

  useEffect(() => {
    const requestKey = `${first}#${version}`;
    latest.current = requestKey;
    api<InboxPage>(first).then(
      (page) => latest.current === requestKey && setState({ key: requestKey, items: page.items, next: page.nextCursor ?? null, total: page.total, pinned: page.pinned }),
      (cause: unknown) => latest.current === requestKey && setState((previous) => ({ key: requestKey, items: previous?.items ?? [], next: null, total: previous?.total ?? 0, pinned: previous?.pinned ?? 0, error: errorMessage(cause) })),
    );
  }, [first, version]);

  // Sau một thao tác: tải lại bảng và số việc đang chờ ở sidebar.
  const reload = () => {
    setVersion((value) => value + 1);
    summary.reload();
  };

  async function more() {
    if (!state?.next) return;
    setMoreLoading(true);
    try {
      const page = await api<InboxPage>(inboxPath(view, state.next));
      setState((previous) => (previous && previous.key === key ? { ...previous, items: [...previous.items, ...page.items], next: page.nextCursor ?? null } : previous));
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setMoreLoading(false);
    }
  }

  async function confirm(order: PaymentOrder) {
    if (!window.confirm(pro.confirmPrompt(order.code, formatVnd(order.amountVnd)))) return;
    try {
      await api(`/admin/pro/orders/${order.code}/confirm`, { method: "POST" });
      toast.success(t.confirmed);
      reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
  }

  const current = state?.key === key ? state : null;
  const shown = current ?? state;
  const isLoading = !current;
  const setFilter = (change: Record<string, string>) => setParams(change, "push", ORDERS_DEFAULTS);
  // Đổi loại thì bỏ trạng thái không có ở loại mới (Đã duyệt không có ở đơn thanh toán).
  const setKind = (kind: string) => setFilter({ kind, ...(statusesFor(kind as OrderKind).includes(view.status) ? {} : { status: "all" }) });
  const statusLabel = (status: OrderStatusFilter) => (status === "all" ? t.all : status === "action" ? t.action : status in pro.orderStatus ? pro.orderStatus[status as keyof typeof pro.orderStatus] : pro.requestStatus[status as keyof typeof pro.requestStatus]);
  const hasFilters = view.kind !== "all" || view.status !== "all" || Boolean(view.query.trim());
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-orders-search" className="sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={statusesFor(view.kind).map((status) => ({ value: status, label: statusLabel(status) }))} />
        <FilterSelect label={t.kind} value={view.kind} onChange={setKind} options={ORDER_KINDS.map((kind) => ({ value: kind, label: t.kinds[kind] }))} />
        {current && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.summary(number.format(current.total), current.pinned)}</span>}
      </div>

      {current?.error && <LoadError locale={locale} message={current.error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.columns.code}</TableHead>
              <TableHead>{t.columns.buyer}</TableHead>
              <TableHead>{t.columns.plan}</TableHead>
              <TableHead className="text-right">{t.columns.amount}</TableHead>
              <TableHead>{t.columns.status}</TableHead>
              <TableHead>{t.columns.created}</TableHead>
              <TableHead className="pr-4" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && state && "opacity-60")}>
            {!state && <SkeletonRows columns={COLUMNS} />}
            {current && !current.error && current.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} onClear={hasFilters ? () => (search.inputProps.onClear(), setParams({ kind: null, status: null, q: null }, "push")) : undefined} />}
            {shown?.items.map((item) => {
              const allowed = canManagePro(actor, item.kind === "ORDER" ? item.order.user : item.request.user);
              const user = item.kind === "ORDER" ? item.order.user : item.request.user;
              const reason = allowed ? undefined : user.id === actor.id ? pro.self : pro.noRight;
              return (
                <TableRow key={`${item.kind}-${item.kind === "ORDER" ? item.order.id : item.request.id}`} className={cn(item.pinned && "bg-warning-bg/40 hover:bg-warning-bg/60")}>
                  {item.kind === "ORDER" ? (
                    <>
                      <TableCell className="py-3 pl-4 font-mono text-meta font-semibold tracking-wide">{item.order.code}</TableCell>
                      <TableCell className="max-w-56">
                        <Buyer name={item.order.user.name} email={item.order.user.email} />
                      </TableCell>
                      <TableCell className="text-ui whitespace-nowrap text-muted-foreground">
                        {item.order.plan} · {item.order.plan === LIFETIME_PLAN ? pro.lifetime : pro.months(item.order.months)}
                        {item.order.promo && <span className="ml-1 text-primary">· {pro.promo}</span>}
                      </TableCell>
                      <TableCell className="text-right text-ui font-semibold whitespace-nowrap tabular-nums">{formatVnd(item.order.amountVnd)}</TableCell>
                      <TableCell>
                        <StatusBadge status={item.order.status} label={pro.orderStatus[item.order.status]} isAction={item.pinned} />
                      </TableCell>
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
                    </>
                  )}
                  <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(item.kind === "ORDER" ? item.order.createdAt : item.request.createdAt))}</TableCell>
                  <TableCell className="pr-4">
                    {item.pinned && (
                      <div className="flex justify-end gap-2" title={reason}>
                        {item.kind === "ORDER" ? (
                          <>
                            <Button size="sm" disabled={!allowed} onClick={() => confirm(item.order)}>
                              <Check aria-hidden />
                              {pro.confirmShort}
                            </Button>
                            <Button size="sm" variant="outline" disabled={!allowed} onClick={() => setDialog({ kind: "cancel", order: item.order })}>
                              {t.cancel}
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button size="sm" disabled={!allowed} onClick={() => setDialog({ kind: "approve", request: item.request })}>
                              <Check aria-hidden />
                              {pro.approve}
                            </Button>
                            <Button size="sm" variant="outline" disabled={!allowed} onClick={() => setDialog({ kind: "reject", request: item.request })}>
                              <X aria-hidden />
                              {pro.reject}
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {current?.next && (
        <div>
          <Button variant="outline" disabled={isMoreLoading} aria-busy={isMoreLoading} onClick={more}>
            {isMoreLoading && <LoaderCircle className="animate-spin" />}
            {pro.more}
          </Button>
        </div>
      )}

      {dialog?.kind === "approve" && <ApproveDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={reload} />}
      {dialog?.kind === "reject" && <RejectDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={reload} />}
      {dialog?.kind === "cancel" && <CancelOrderDialog locale={locale} order={dialog.order} onClose={() => setDialog(null)} onDone={reload} />}
    </div>
  );
}

function Buyer({ name, email }: { name?: string; email: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-ui font-medium text-foreground" title={name ?? email}>{name ?? email}</p>
      {name && <p className="truncate text-meta text-muted-foreground" title={email}>{email}</p>}
    </div>
  );
}

// Nhãn trạng thái không xuống dòng: cần xử lý (hổ phách), xong (xanh), chờ chuyển (xanh dương), còn lại xám.
export function StatusBadge({ status, label, isAction = false }: { status: string; label: string; isAction?: boolean }) {
  const tone = isAction ? "bg-warning-bg text-warning" : status === "CONFIRMED" || status === "APPROVED" || status === "ACCEPTED" ? "bg-success-bg text-success" : status === "PENDING" ? "bg-primary-light text-primary" : status === "REJECTED" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return <span className={cn("inline-flex h-6 items-center px-2 text-meta font-medium whitespace-nowrap", tone)}>{label}</span>;
}
