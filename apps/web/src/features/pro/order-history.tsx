"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { orderStrings } from "./order-strings";
import { formatVnd, type ProOrder } from "./types";

const formatTime = (locale: Locale, iso: string, withTime = false) =>
  new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}) }).format(new Date(iso));

// Nội dung đơn sau khi đặt: đủ các mục đã hiện ở giỏ hàng (Luật Thương mại điện tử 2025, Điều 12 khoản 3), xem được lúc nào cũng được.
export function orderRows(locale: Locale, order: ProOrder): [string, string][] {
  const { receiptRows: label, values, status } = orderStrings(locale).history;
  const regular = Math.max(order.regularPriceVnd ?? order.amountVnd, order.amountVnd);
  const off = regular - order.amountVnd;
  const isForever = order.lifetime || order.tier === "NOTEBOOK" || order.tier === "COURSE";
  const term = isForever ? values.forever : (order.days ?? 0) > 0 ? values.days(order.days!) : values.months(order.months);
  return [
    [label.code, order.code],
    [label.status, status[order.status]],
    [label.orderedAt, formatTime(locale, order.createdAt, true)],
    ...(order.confirmedAt ? ([[label.paidAt, formatTime(locale, order.confirmedAt, true)]] as [string, string][]) : []),
    [label.plan, order.planName ?? order.plan],
    [label.quantity, "1"],
    [label.term, term],
    [label.delivery, values.delivery],
    [label.deliveryTime, values.deliveryTime],
    [label.promo, order.voucherCode ? values.voucher(order.voucherCode) : order.creditVnd ? values.credit : off > 0 ? values.promo : values.none],
    [label.payment, values.payment],
    [label.regular, formatVnd(regular)],
    ...(off > 0 ? ([[label.discount, `-${formatVnd(off)}`]] as [string, string][]) : []),
    [label.tax, values.tax],
    [label.shipping, formatVnd(0)],
    [label.other, formatVnd(0)],
    [label.total, formatVnd(order.amountVnd)],
  ];
}

// Lịch sử đơn trên /me/pro (09/12/2026, GET /api/pro/orders): đơn đã trả (xem biên nhận), đơn đang mở (thanh toán tiếp
// ngay phía trên), đơn đã huỷ. Đơn bị thay khi đổi gói / mã và đơn hết hạn không hiện (API lọc). Chưa có đơn nào thì ẩn cả
// mục, để người lần đầu vào trang không thấy một khối rỗng. isOwnPage: ở /me/orders/ (menu tài khoản), nơi không có đơn thì nói rõ
// và chỉ sang trang gói, còn "Thanh toán tiếp" mở trang thanh toán.
export function OrderHistory({ locale, isOwnPage = false }: { locale: Locale; isOwnPage?: boolean }) {
  const t = orderStrings(locale).history;
  const [orders, setOrders] = useState<ProOrder[] | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const [receipt, setReceipt] = useState<ProOrder | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<ProOrder[]>(`/pro/orders?locale=${locale}`).then(
      (value) => !isCancelled && (setOrders(value), setError(false)),
      () => !isCancelled && setError(true),
    );
    return () => {
      isCancelled = true;
    };
  }, [locale, version]);

  if (error)
    return (
      <p role="alert" className="flex flex-wrap items-center gap-3 text-ui text-muted-foreground">
        {t.loadFailed}
        <Button size="sm" variant="outline" onClick={() => setVersion((value) => value + 1)}>
          {orderStrings(locale).retry}
        </Button>
      </p>
    );
  if (!orders) return isOwnPage ? <div aria-busy="true" className="mt-6 h-56 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" /> : null;
  if (orders.length === 0)
    return isOwnPage ? (
      <div className="mt-6 rounded-2xl border border-border bg-card p-6">
        <p className="text-ui text-foreground">{t.empty}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={localePath(locale, "/pro/")} prefetch={false}>
            {t.seePlans}
          </Link>
        </Button>
      </div>
    ) : null;

  return (
    <section aria-labelledby="pro-history" className={cn("overflow-clip rounded-2xl border border-border bg-card", isOwnPage ? "mt-6" : "mt-4")}>
      <h2 id="pro-history" className={isOwnPage ? "sr-only" : "border-b border-border px-5 py-3 text-item text-foreground sm:px-6"}>
        {t.title}
      </h2>
      <ul className="divide-y divide-border">
        {orders.map((order) => (
          <li key={order.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_auto_8.5rem] sm:px-6">
            <div className="min-w-0">
              <p className="font-mono text-ui font-semibold tracking-wide text-foreground">{order.code}</p>
              <p className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
                <span className="min-w-0 truncate">{order.planName ?? order.plan}</span>
                <span className="tabular-nums">{formatTime(locale, order.confirmedAt ?? order.createdAt)}</span>
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-ui font-semibold text-foreground tabular-nums">{formatVnd(order.amountVnd)}</span>
              <span className="text-meta whitespace-nowrap text-muted-foreground">{t.status[order.status]}</span>
            </div>
            <div className="max-sm:col-span-2 sm:justify-self-end">
              <div className="flex gap-2 sm:flex-col">
                {order.status === "PENDING" && (
                  <Button size="sm" className="max-sm:flex-1" asChild>
                    <a href={isOwnPage ? `${localePath(locale, "/me/pro/")}#pro-pay` : "#pro-pay"}>{t.payNow}</a>
                  </Button>
                )}
                <Button size="sm" variant="outline" className="max-sm:flex-1" onClick={() => setReceipt(order)}>
                  {order.status === "CONFIRMED" ? t.receipt : t.detail}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {receipt && <ReceiptDialog locale={locale} order={receipt} onClose={() => setReceipt(null)} />}
    </section>
  );
}

function ReceiptDialog({ locale, order, onClose }: { locale: Locale; order: ProOrder; onClose: () => void }) {
  const t = orderStrings(locale).history;
  const isPaid = order.status === "CONFIRMED";
  const title = isPaid ? t.receiptTitle(order.code) : t.detailTitle(order.code);
  const rows = orderRows(locale, order);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-0 overflow-y-auto p-0 sm:max-w-lg">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-subhead text-foreground">{title}</DialogTitle>
          <DialogDescription className="sr-only">{title}</DialogDescription>
        </div>
        <dl className="mx-6 mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border border-border bg-muted/40 px-4 py-3 text-ui">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className={cn("text-right tabular-nums", label === t.receiptRows.total && "font-semibold", label === t.receiptRows.code && "font-mono")}>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button type="button" variant="secondary" className="h-11 md:h-10">
              {t.close}
            </Button>
          </DialogClose>
          <Button type="button" className="h-11 md:h-10" onClick={() => window.print()}>
            {t.print}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
