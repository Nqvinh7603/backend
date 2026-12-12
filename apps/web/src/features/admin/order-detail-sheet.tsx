"use client";

import { ExternalLink, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { InboxItem, OrderTimelineEntry, PaymentOrder, ProRequest, ProUser } from "@/features/api/client";
import { LIFETIME_PLAN } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { lacksBankFeed } from "./confirm-order";
import { orderDiscount, orderTimeline, type OrderMoment } from "./order-detail-format";
import { intentStageLabel, orderStatusView, timelineLabel } from "./order-status";
import { useResource } from "./use-resource";
import { Row, Section } from "./person-detail-sheet";
import { formatDate, formatVnd } from "./pro-format";
import { proStrings } from "./pro-strings";
import { pageHref } from "./sections";

const TEXT = {
  vi: {
    order: "Đơn thanh toán",
    request: "Yêu cầu Pro",
    buyer: "Người mua",
    openPerson: "Xem người dùng",
    status: "Trạng thái",
    code: "Mã đơn",
    codeNote: "cũng là nội dung chuyển khoản",
    plan: "Gói",
    amount: "Số tiền",
    discount: "Giảm giá",
    voucher: "Mã",
    saved: (amount: string) => `bớt ${amount}`,
    moments: { created: "Tạo lúc", claimed: "Báo đã chuyển", confirmed: "Xác nhận", cancelled: "Huỷ lúc", expires: "Hạn thanh toán" } satisfies Record<OrderMoment, string>,
    cancelReason: "Lý do huỷ",
    bonus: "Tháng tặng thêm",
    bonusMonths: (months: number) => `+${months} tháng`,
    credit: "Trừ Pro còn lại",
    creditValue: (amount: string, days: number) => `−${amount} (Pro trả phí còn ${days} ngày, dùng hết khi Max mở)`,
    stage: "Đã tới bước",
    timeline: "Diễn biến",
    timelineEmpty: "Chưa có hoạt động nào khác.",
    timelineFailed: "Chưa tải được diễn biến.",
    providerRef: "Mã giao dịch NH",
    goal: "Mục tiêu",
    profile: "Hồ sơ",
    requested: "Gửi lúc",
    decided: "Xử lý",
    rejectNote: "Lý do từ chối",
    note: "Ghi chú",
  },
  en: {
    order: "Payment order",
    request: "Pro request",
    buyer: "Buyer",
    openPerson: "View person",
    status: "Status",
    code: "Order code",
    codeNote: "also the transfer memo",
    plan: "Plan",
    amount: "Amount",
    discount: "Discount",
    voucher: "Code",
    saved: (amount: string) => `${amount} off`,
    moments: { created: "Created", claimed: "Marked paid", confirmed: "Confirmed", cancelled: "Cancelled", expires: "Pay by" } satisfies Record<OrderMoment, string>,
    cancelReason: "Cancel reason",
    bonus: "Bonus months",
    bonusMonths: (months: number) => `+${months} month${months === 1 ? "" : "s"}`,
    credit: "Pro credit",
    creditValue: (amount: string, days: number) => `−${amount} (${days} day${days === 1 ? "" : "s"} of paid Pro, used up when Max starts)`,
    stage: "Furthest step",
    timeline: "Activity",
    timelineEmpty: "No other activity yet.",
    timelineFailed: "Could not load the activity.",
    providerRef: "Bank reference",
    goal: "Goal",
    profile: "Profile",
    requested: "Sent",
    decided: "Decided",
    rejectNote: "Rejection reason",
    note: "Note",
  },
} satisfies Record<Locale, unknown>;

type Text = (typeof TEXT)["vi"];

// Ngăn chi tiết một dòng của bảng Đơn hàng (07/12/2026): bấm dòng (hay Enter / Space khi dòng có focus) thì ngăn ~400px
// trượt ra bên phải, cùng khuôn với ngăn Chi tiết người dùng. Dữ liệu lấy luôn từ dòng của /admin/pro/inbox (không gọi API
// thêm), chỉ hiện mục có giá trị. `actions` là các nút xử lý của dòng (cùng luật quyền); không chặn bảng (modal={false}).
export function OrderDetailSheet({ locale, item, actions, canOpenPerson, onClose }: { locale: Locale; item: InboxItem | undefined; actions?: ReactNode; canOpenPerson: boolean; onClose: () => void }) {
  const text = TEXT[locale];
  const pro = proStrings(locale);
  const user = item ? (item.kind === "ORDER" ? item.order.user : item.request.user) : null;
  const createdAt = item ? (item.kind === "ORDER" ? item.order.createdAt : item.request.createdAt) : null;

  return (
    <Sheet open={Boolean(item)} modal={false} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[25rem]"
        // Bấm dòng khác thì đổi dòng đang xem; bấm trong hộp thoại Duyệt / Từ chối / Huỷ mở từ ngăn thì giữ ngăn.
        onInteractOutside={(event) => {
          if ((event.target as Element | null)?.closest?.("[data-order-row], [role=dialog], [role=alertdialog]")) event.preventDefault();
        }}
      >
        {item && user && (
          <>
            <div className="flex flex-col gap-1.5 border-b border-border px-5 pt-5 pb-4 pr-14">
              <SheetTitle className={item.kind === "ORDER" ? "font-mono text-item tracking-wide" : "text-item"}>{item.kind === "ORDER" ? item.order.code : `${text.request} #${item.request.id}`}</SheetTitle>
              <SheetDescription className="text-meta">
                {item.kind === "ORDER" ? text.order : text.request} · {formatDate(locale, createdAt, true)}
              </SheetDescription>
            </div>
            <div className="flex flex-1 flex-col gap-7 overflow-y-auto px-5 py-5">
              {actions}
              <Buyer locale={locale} text={text} user={user} canOpenPerson={canOpenPerson} />
              {item.kind === "ORDER" ? (
                <>
                  <OrderBody locale={locale} text={text} order={item.order} pinned={item.pinned} />
                  <OrderActivity locale={locale} text={text} code={item.order.code} />
                </>
              ) : <RequestBody locale={locale} text={text} request={item.request} statusLabel={pro.requestStatus[item.request.status]} pinned={item.pinned} />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Buyer({ locale, text, user, canOpenPerson }: { locale: Locale; text: Text; user: ProUser; canOpenPerson: boolean }) {
  const name = user.name || user.email;
  return (
    <Section title={text.buyer}>
      <div className="flex items-center gap-3">
        <Avatar className="size-10">
          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
          <MemberFallback id={user.id} name={user.name} email={user.email} />
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-ui font-medium text-foreground" title={name}>{name}</p>
          {user.name && <p className="truncate text-meta text-muted-foreground" title={user.email}>{user.email}</p>}
        </div>
      </div>
      {canOpenPerson && (
        <Link href={pageHref(locale, "people", { user: String(user.id) })} className="inline-flex min-h-8 w-fit items-center gap-1.5 border border-border bg-card px-3 text-meta font-semibold text-foreground transition-colors hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          <UserRound className="size-3.5" aria-hidden />
          {text.openPerson}
        </Link>
      )}
    </Section>
  );
}

function OrderBody({ locale, text, order, pinned }: { locale: Locale; text: Text; order: PaymentOrder; pinned: boolean }) {
  const pro = proStrings(locale);
  const view = orderStatusView(order, locale);
  const discount = orderDiscount(order);
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
      <Row label={text.status}>
        <StatusBadge status={order.status} label={view.label} isAction={pinned} isMuted={view.muted} hint={view.hint} />
        {order.status === "PAID_CLAIMED" && lacksBankFeed(order) && <span className="ml-2 text-meta text-muted-foreground">{pro.noFeed}</span>}
        {view.muted && view.hint && <span className="mt-1 block text-meta text-muted-foreground">{view.hint}</span>}
      </Row>
      {order.intentStage && <Row label={text.stage}>{intentStageLabel(order.intentStage, locale)}</Row>}
      <Row label={text.code}>
        <span className="font-mono font-semibold tracking-wide">{order.code}</span>
        <span className="block text-meta text-muted-foreground">{text.codeNote}</span>
      </Row>
      <Row label={text.plan}>
        {order.plan} · {order.plan === LIFETIME_PLAN ? pro.lifetime : (order.days ?? 0) > 0 ? pro.days(order.days!) : pro.months(order.months)}
      </Row>
      <Row label={text.amount}>
        <span className="font-semibold tabular-nums">{formatVnd(order.amountVnd)}</span>
        {discount && discount.saved > 0 && <span className="ml-2 text-meta text-muted-foreground tabular-nums line-through">{formatVnd(order.regularPriceVnd!)}</span>}
      </Row>
      {discount && (
        <Row label={text.discount}>
          {discount.kind === "voucher" ? <>{text.voucher} <span className="font-mono">{discount.code}</span></> : pro.promo}
          {discount.saved > 0 && <span className="text-muted-foreground"> · {text.saved(formatVnd(discount.saved))}</span>}
        </Row>
      )}
      {(order.creditVnd ?? 0) > 0 && (
        <Row label={text.credit}>
          <span className="tabular-nums">{text.creditValue(formatVnd(order.creditVnd!), order.creditDays ?? 0)}</span>
        </Row>
      )}
      {orderTimeline(order).map(({ moment, at }) => (
        <Row key={moment} label={text.moments[moment]}>
          <span className="tabular-nums">{formatDate(locale, at, true)}</span>
        </Row>
      ))}
      {order.cancelReason && (
        <Row label={text.cancelReason}>
          <span className="whitespace-pre-wrap">{order.cancelReason}</span>
        </Row>
      )}
      {order.providerRef && (
        <Row label={text.providerRef}>
          <span className="font-mono text-meta break-all">{order.providerRef}</span>
        </Row>
      )}
      {(order.bonusMonths ?? 0) > 0 && <Row label={text.bonus}>{text.bonusMonths(order.bonusMonths!)}</Row>}
    </dl>
  );
}

// Diễn biến của đơn (09/12/2026, GET /api/admin/pro/orders/{code}/timeline): người mua thấy QR, chép nội dung, rời trang
// (phễu), webhook / xác nhận / huỷ (audit), email nhắc và email đã nhận tiền. Mốc của chính đơn nằm ở bảng phía trên.
function OrderActivity({ locale, text, code }: { locale: Locale; text: Text; code: string }) {
  const timeline = useResource<OrderTimelineEntry[]>(`/admin/pro/orders/${code}/timeline`);
  return (
    <Section title={text.timeline}>
      {timeline.error ? (
        <p className="text-ui text-destructive">{text.timelineFailed}</p>
      ) : !timeline.data ? (
        <div className="h-16 animate-pulse bg-muted" />
      ) : timeline.data.length === 0 ? (
        <p className="text-ui text-muted-foreground">{text.timelineEmpty}</p>
      ) : (
        <ol className="grid gap-2 border-l border-border pl-4">
          {timeline.data.map((entry, index) => (
            <li key={`${entry.kind}-${entry.at}-${index}`} className="relative text-ui">
              <span aria-hidden className={cn("absolute top-1.5 -left-[1.3rem] size-2 rounded-full", entry.kind.startsWith("audit.") ? "bg-primary" : entry.kind.startsWith("mail.") ? "bg-success" : "bg-muted-foreground/50")} />
              <span className="text-foreground">{timelineLabel(entry.kind, locale)}</span>
              {entry.detail && <span className="ml-1.5 font-mono text-meta text-muted-foreground break-all">{entry.detail}</span>}
              <span className="block text-meta text-muted-foreground tabular-nums">{formatDate(locale, entry.at, true)}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

function RequestBody({ locale, text, request, statusLabel, pinned }: { locale: Locale; text: Text; request: ProRequest; statusLabel: string; pinned: boolean }) {
  const decided = request.decidedAt ? [request.decidedByEmail, formatDate(locale, request.decidedAt, true)].filter(Boolean).join(" · ") : request.decidedByEmail;
  return (
    <>
      {request.goal?.trim() && (
        <Section title={text.goal}>
          <p className="text-ui whitespace-pre-wrap break-words text-foreground">{request.goal.trim()}</p>
        </Section>
      )}
      <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-ui">
        <Row label={text.status}>
          <StatusBadge status={request.status} label={statusLabel} isAction={pinned} />
        </Row>
        <Row label={text.requested}>
          <span className="tabular-nums">{formatDate(locale, request.createdAt, true)}</span>
        </Row>
        {request.profileUrl && (
          <Row label={text.profile}>
            <a href={request.profileUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 text-primary hover:underline">
              <span className="break-all">{request.profileUrl}</span>
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
            </a>
          </Row>
        )}
        {decided && <Row label={text.decided}>{decided}</Row>}
        {request.decisionNote && (
          <Row label={request.status === "REJECTED" ? text.rejectNote : text.note}>
            <span className="whitespace-pre-wrap">{request.decisionNote}</span>
          </Row>
        )}
      </dl>
    </>
  );
}

// Nhãn trạng thái không xuống dòng (bảng Đơn hàng, ngăn chi tiết, Kiểm duyệt): cần xử lý (hổ phách), xong (xanh), chờ chuyển
// (xanh dương), còn lại xám.
// isMuted: đơn không cần ai xử lý (bị thay, chờ chuyển tự hết hạn, hết hạn): chữ nhạt, viền mảnh. hint: title khi rê chuột.
export function StatusBadge({ status, label, isAction = false, isMuted = false, hint }: { status: string; label: string; isAction?: boolean; isMuted?: boolean; hint?: string }) {
  const tone = isAction ? "bg-warning-bg text-warning" : isMuted ? "border border-border bg-transparent text-muted-foreground" : status === "CONFIRMED" || status === "APPROVED" || status === "ACCEPTED" ? "bg-success-bg text-success" : status === "PENDING" ? "bg-primary-light text-primary" : status === "REJECTED" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground";
  return (
    <span title={hint} className={cn("inline-flex h-6 items-center px-2 text-meta font-medium whitespace-nowrap", tone)}>
      {label}
    </span>
  );
}
