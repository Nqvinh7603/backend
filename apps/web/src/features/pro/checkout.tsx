"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { cn } from "@/lib/utils";
import { CopyField } from "./copy-field";
import { PriceTag } from "./price-tag";
import { QrCode } from "./qr-code";
import { ProRequestForm } from "./request-form";
import { proStrings } from "./strings";
import { formatVnd, planOrder, type ProOrder } from "./types";
import { useProStatus } from "./use-pro-status";
import { isVoucherError, normalizeVoucher, orderNote, planPrice, voucherCheckError, type VoucherQuote } from "./voucher";
import { reportFunnel } from "@/features/activation/funnel";
import { profile } from "@/features/about/profile";
import { OfferOptIn } from "@/features/account/offer-opt-in";

function requestedPlan() {
  if (typeof window === "undefined") return null;
  const plan = new URLSearchParams(window.location.search).get("plan");
  return plan && /^[A-Z0-9_]{2,16}$/.test(plan) ? plan : null;
}

// ?voucher=TET20 (link trong email, banner): điền sẵn ô mã giảm giá.
function requestedVoucher() {
  if (typeof window === "undefined") return "";
  return (new URLSearchParams(window.location.search).get("voucher") ?? "").replace(/\s+/g, "").toUpperCase().slice(0, 16);
}

const formatDate = (locale: Locale, iso: string, withTime = false) =>
  new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) }).format(new Date(iso));

// Trang /me/pro: chọn gói → tạo đơn (mã nội dung chuyển khoản riêng, hết hạn sau 24 giờ) → VietQR động (số tiền + nội dung
// điền sẵn) kèm chủ tài khoản, số tiền, nội dung để chép → "Tôi đã chuyển khoản" → chờ chủ site xác nhận.
// Chuỗi VietQR chỉ có trong câu trả lời của API cho chính chủ đơn (đã đăng nhập), không nằm trong HTML dựng sẵn.
export function ProCheckout({ locale }: { locale: Locale }) {
  const text = proStrings(locale);
  const t = text.checkout;
  const { status, error, setStatus, reload } = useProStatus(locale);
  const isWaiting = !!status?.autoConfirm && !!status.order && (status.order.status === "PENDING" || status.order.status === "PAID_CLAIMED");
  // Đơn đang mở và ngân hàng báo tự động: hỏi lại trạng thái 5 giây một lần (tối đa 30 phút) để mở Pro ngay khi tiền về.
  const hadOpenOrder = useRef(false);
  const [isPaid, setPaid] = useState(false);
  useEffect(() => {
    if (!isWaiting) return;
    hadOpenOrder.current = true;
    const started = Date.now();
    const timer = setInterval(() => (Date.now() - started > 30 * 60_000 ? clearInterval(timer) : reload()), 5000);
    return () => clearInterval(timer);
  }, [isWaiting, reload]);
  useEffect(() => {
    if (hadOpenOrder.current && status?.entitlement) setPaid(true);
  }, [status?.entitlement]);
  // Đến từ bảng mời Pro: ?plan=<mã> mở sẵn gói đó (thường là gói đang ưu đãi). Lần vẽ đầu là khung chờ (chưa có status),
  // nên đọc URL ngay trong hàm khởi tạo không lệch với bản dựng trên server.
  const [selected, setSelected] = useState<string | null>(requestedPlan);
  // Mở trang thanh toán là một bước của phễu (API đếm mỗi người một lần mỗi ngày).
  useEffect(() => {
    reportFunnel("checkout_opened", requestedPlan() ? "upsell" : "");
  }, []);
  const [state, setState] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false });
  // Mã giảm giá: ô nhập, báo giá của API khi mã hợp lệ, lỗi của mã. Mã chỉ gửi kèm đơn khi API đã nhận nó.
  const [voucherInput, setVoucherInput] = useState(requestedVoucher);
  const [voucher, setVoucher] = useState<{ quote?: VoucherQuote; error?: string; isChecking?: boolean }>({});
  const v = t.voucher;

  async function checkVoucher(raw: string) {
    const code = normalizeVoucher(raw);
    if (!code) return setVoucher({ error: v.format });
    setVoucher({ isChecking: true });
    try {
      setVoucher({ quote: await api<VoucherQuote>(`/pro/vouchers/${code}?locale=${locale}`) });
    } catch (cause) {
      setVoucher({ error: v.errors[voucherCheckError(cause instanceof ApiError ? cause.code : undefined)] });
    }
  }
  // Đến bằng ?voucher=: kiểm luôn một lần, để giá hiện đã tính mã.
  const autoChecked = useRef(false);
  useEffect(() => {
    if (autoChecked.current || !status || !requestedVoucher()) return;
    autoChecked.current = true;
    void checkVoucher(requestedVoucher());
  });

  if (error) return <p className="text-ui text-destructive">{error}</p>;
  if (!status) return <div className="h-64 animate-pulse border border-border bg-card" />;
  const order = status.order;
  const setOrder = (next: ProOrder | null) => setStatus({ ...status, order: next });
  const plans = [...status.plans].sort(planOrder);
  const plan = (selected && plans.some((item) => item.code === selected) ? selected : null) ?? plans[0]?.code;

  async function run(action: () => Promise<void>) {
    setState({ isBusy: true });
    try {
      await action();
      setState({ isBusy: false });
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.code : undefined;
      if (isVoucherError(code)) return setState({ isBusy: false, error: t.voucher.errors[code] });
      setState({ isBusy: false, error: code && code in t.errors ? t.errors[code as keyof typeof t.errors] : t.errors.generic });
    }
  }

  // Đã có Pro trọn đời (API mới báo lifetime): không còn gói nào để mua, API cũng chặn tạo đơn (already_lifetime).
  const hasLifetime = status.lifetime === true && !status.bypass;
  const header = hasLifetime ? null : status.bypass ? t.bypass : status.entitlement ? (status.entitlement.expiresAt ? t.current(formatProLastDay(locale, status.entitlement.expiresAt)) : t.unlimited) : null;

  return (
    <div className="grid gap-6">
      {isPaid && (
        <p role="status" className="border border-success px-4 py-3 text-ui font-medium text-success">
          {t.paid}
        </p>
      )}
      {header && <p className="border border-border bg-muted px-4 py-3 text-ui text-foreground">{header}</p>}
      {hasLifetime && !order ? (
        <section role="status" className="border border-primary bg-primary/5 p-5">
          <h2 className="text-item text-foreground">{t.lifetimeOwned}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.lifetimeOwnedBody}</p>
        </section>
      ) : !status.paymentsEnabled && !order ? (
        <section className="border border-border bg-card p-5">
          <h2 className="text-item text-foreground">{t.closed}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.closedBody}</p>
        </section>
      ) : order && (order.status === "PENDING" || order.status === "PAID_CLAIMED") ? (
        <section aria-labelledby="pro-pay" className="border border-border bg-card">
          <div className="grid gap-6 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6">
            <div className="flex flex-col items-center gap-2">
              {order.qrPayload && <QrCode payload={order.qrPayload} label={t.qrAlt(formatVnd(order.amountVnd), order.memo ?? order.code)} />}
              <p className="text-meta text-muted-foreground">VietQR · Napas 247</p>
            </div>
            <div className="min-w-0">
              <h2 id="pro-pay" className="text-subhead text-foreground">
                {t.payTitle}
              </h2>
              <p className="mt-1 text-ui text-muted-foreground">
                {order.planName ?? order.plan} · {order.lifetime ? text.lifetime : text.perMonths(order.months)}
              </p>
              <div className="mt-3">
                {order.accountName && <CopyField label={t.accountName} value={order.accountName} copyLabel={t.copy} copiedLabel={t.copied} />}
                <CopyField label={t.amount} value={formatVnd(order.amountVnd)} copyValue={String(order.amountVnd)} copyLabel={t.copy} copiedLabel={t.copied} />
                <OrderNoteLine note={orderNote(order, voucher.quote?.code)} text={v} />
                <CopyField label={t.memo} value={order.memo ?? order.code} copyLabel={t.copy} copiedLabel={t.copied} hint={t.memoHint} emphasize />
              </div>
            </div>
          </div>
          <ol className="grid gap-1.5 border-t border-border px-5 py-4 text-ui text-foreground sm:px-6">
            {(status.autoConfirm ? t.autoSteps : t.steps).map((step, index) => (
              <li key={step} className="flex gap-2">
                <span className="font-semibold text-primary tabular-nums">{index + 1}.</span>
                {step}
              </li>
            ))}
          </ol>
          <TrustList title={t.trustTitle} items={t.trust(Boolean(status.autoConfirm), profile.links.email)} />
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
            {status.autoConfirm ? (
              <>
                <p role="status" className="flex items-center gap-2 text-ui text-muted-foreground">
                  <span className="size-2 animate-pulse rounded-full bg-primary" aria-hidden="true" />
                  {t.waiting}
                </p>
                <Button variant="outline" disabled={state.isBusy} onClick={() => run(async () => (await api(`/pro/orders/${order.code}/cancel`, { method: "POST" }), setOrder(null)))}>
                  {t.cancel}
                </Button>
              </>
            ) : order.status === "PAID_CLAIMED" ? (
              <p role="status" className="text-ui font-medium text-success">
                {t.claimed}
              </p>
            ) : (
              <>
                <Button disabled={state.isBusy} onClick={() => run(async () => setOrder(await api<ProOrder>(`/pro/orders/${order.code}/claim?locale=${locale}`, { method: "POST" })))}>
                  {state.isBusy ? t.claiming : t.claim}
                </Button>
                <Button variant="outline" disabled={state.isBusy} onClick={() => run(async () => (await api(`/pro/orders/${order.code}/cancel`, { method: "POST" }), setOrder(null)))}>
                  {t.cancel}
                </Button>
                <span className="text-meta text-muted-foreground">{t.expires(formatDate(locale, order.expiresAt, true))}</span>
              </>
            )}
          </div>
        </section>
      ) : (
        <section aria-labelledby="pro-plans" className="border border-border bg-card p-5 sm:p-6">
          <h2 id="pro-plans" className="text-subhead text-foreground">
            {t.choose}
          </h2>
          <div role="radiogroup" aria-labelledby="pro-plans" className={cn("mt-4 grid gap-3 sm:grid-cols-2", plans.length > 2 && "lg:grid-cols-3")}>
            {plans.map((item) => {
              const price = planPrice(item, voucher.quote);
              const isActive = item.code === plan;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => setSelected(item.code)}
                  className={cn("cursor-pointer border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", isActive ? "border-primary bg-primary/5" : "border-border hover:bg-item-hover")}
                >
                  <span className="block text-item text-foreground">{item.name}</span>
                  <PriceTag locale={locale} plan={item} quote={voucher.quote} className="mt-1 block text-ui" />
                  <span className="mt-1 block text-meta text-muted-foreground">{item.lifetime ? t.oneTime : t.perMonth(formatVnd(Math.round(price.price / item.months / 1000) * 1000))}</span>
                </button>
              );
            })}
          </div>
          <form
            className="mt-5 flex flex-col gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void checkVoucher(voucherInput);
            }}
          >
            <label htmlFor="pro-voucher" className="text-ui font-medium text-foreground">
              {v.label}
            </label>
            <div className="flex max-w-md gap-2">
              <Input id="pro-voucher" value={voucherInput} placeholder={v.placeholder} autoComplete="off" spellCheck={false} maxLength={16} aria-invalid={Boolean(voucher.error)} aria-describedby="pro-voucher-status" onChange={(event) => setVoucherInput(event.target.value.toUpperCase())} className="h-11 bg-background font-mono tracking-wide uppercase md:h-10" />
              {voucher.quote ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 md:h-10"
                  onClick={() => {
                    setVoucher({});
                    setVoucherInput("");
                  }}
                >
                  {v.remove}
                </Button>
              ) : (
                <Button type="submit" variant="outline" className="h-11 md:h-10" disabled={voucher.isChecking || !voucherInput.trim()}>
                  {voucher.isChecking ? v.checking : v.apply}
                </Button>
              )}
            </div>
            <p id="pro-voucher-status" role={voucher.error ? "alert" : "status"} className={cn("text-meta", voucher.error ? "text-destructive" : "text-success")}>
              {voucher.error ?? (voucher.quote ? v.valid(voucher.quote.code) : "")}
            </p>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button disabled={state.isBusy || !plan} onClick={() => run(async () => setOrder(await api<ProOrder>("/pro/orders", { method: "POST", body: { plan, locale, ...(voucher.quote ? { voucher: voucher.quote.code } : {}) } })))}>
              {state.isBusy ? t.creating : t.createOrder}
            </Button>
            <Link href={localePath(locale, "/terms/")} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.terms}
            </Link>
          </div>
          <OfferOptIn locale={locale} source="checkout" className="mt-5 border-t border-border pt-4" />
          <div className="-mx-5 mt-5 -mb-5 sm:-mx-6 sm:-mb-6">
            <TrustList title={t.trustTitle} items={t.trust(Boolean(status.autoConfirm), profile.links.email)} />
          </div>
        </section>
      )}
      {state.error && (
        <p role="alert" className="text-ui text-destructive">
          {state.error}
        </p>
      )}
      {!status.bypass && !status.entitlement && <ProRequestForm locale={locale} request={status.request} onChanged={(request) => setStatus({ ...status, request })} />}
    </div>
  );
}

function OrderNoteLine({ note, text }: { note: ReturnType<typeof orderNote>; text: ReturnType<typeof proStrings>["checkout"]["voucher"] }) {
  if (!note) return null;
  const message = note.kind === "voucher" ? text.applied(note.code, note.percent) : note.kind === "promoBetter" ? text.promoBetter(note.code) : text.promo;
  return <p className="mt-1 text-meta font-medium text-primary">{message}</p>;
}

function TrustList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="border-t border-border px-5 py-4 sm:px-6">
      <h3 className="text-ui font-semibold text-foreground">{title}</h3>
      <ul className="mt-2 grid gap-1.5 text-ui text-muted-foreground">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-success" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
