"use client";

import { TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, type InboxPage, type PaymentOrder, type ProPlan, type ProPromo, type ProRequest, type ProUser } from "@/features/api/client";
import { planChangeLine } from "@/features/pro/price-change";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { BANK_REF_MAX, BANK_REF_MIN, canSubmitConfirm, normalizeBankRef } from "./confirm-order";
import { DateField, FormDialog, TextField } from "./pro-dialogs";
import { dateParam, formatVnd, GRANT_TERMS, grantDays, grantExpiry, todayParam, type GrantTerm } from "./pro-format";
import { proStrings, type ProStrings } from "./pro-strings";
import { MaxLaunchSection } from "./pro-timeline-view";
import { LoadError, TableSkeleton } from "./list-states";
import { errorMessage, useResource } from "./use-resource";

// Mảnh Pro của khu quản trị (quyền members.approve): hộp duyệt / từ chối yêu cầu, xác nhận / huỷ đơn (dùng ở bảng Đơn hàng,
// orders-panel.tsx), cấp Pro theo email, gói và ưu đãi ra mắt (Cài đặt › Gói & mã giảm giá).
// Luật hạng (chỉ người xếp dưới mình, không phải chính mình) chép từ API để tắt nút vô dụng; server vẫn kiểm lại.

export function UserCell({ user }: { user: ProUser }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-ui font-semibold text-foreground" title={user.name ?? user.email}>{user.name ?? user.email}</p>
      {user.name && <p className="truncate text-meta text-muted-foreground" title={user.email}>{user.email}</p>}
    </div>
  );
}

// Lỗi có Thử lại, đang tải là khung chờ dạng dòng (list-states.tsx), rỗng là một ô có lời nhắn.
export function ListState({ locale, error, isEmpty, isLoading, empty, loading, onRetry }: { locale: Locale; error: string | null; isEmpty: boolean; isLoading: boolean; empty: string; loading: string; onRetry?: () => void }) {
  return (
    <>
      {error && <LoadError locale={locale} message={error} onRetry={onRetry} />}
      {isLoading && !error && (
        <>
          <span className="sr-only" role="status">
            {loading}
          </span>
          <TableSkeleton rows={4} />
        </>
      )}
      {isEmpty && <p className="border border-border bg-card p-8 text-center text-ui text-muted-foreground">{empty}</p>}
    </>
  );
}

export function StatusText({ status, label }: { status: string; label: string }) {
  const tone = status === "PENDING" || status === "PAID_CLAIMED" ? "text-warning" : status === "APPROVED" || status === "CONFIRMED" ? "text-success" : status === "REJECTED" ? "text-destructive" : "text-muted-foreground";
  return <span className={cn("text-meta font-semibold", tone)}>{label}</span>;
}

export function ApproveDialog({ locale, request, onClose, onDone }: { locale: Locale; request: ProRequest; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  // Điền sẵn "hết ngày mai": dùng thử là 1 ngày, để trống mới là không thời hạn.
  const [expiresAt, setExpiresAt] = useState(() => todayParam(new Date(Date.now() + 86_400_000)));
  const [note, setNote] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.approveTitle(request.user.email)}
      description={text.approveBody}
      submitLabel={text.approve}
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/requests/${request.id}/approve`, { method: "POST", body: { expiresAt: dateParam(expiresAt), note: note.trim() || undefined } });
        onDone();
      }}
    >
      <DateField locale={locale} id="approve-expires" label={text.expiresAt} value={expiresAt} onChange={setExpiresAt} />
      <TextField id="approve-note" label={text.note} value={note} onChange={setNote} isMultiline />
    </FormDialog>
  );
}

export function RejectDialog({ locale, request, onClose, onDone }: { locale: Locale; request: ProRequest; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  const [reason, setReason] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.rejectTitle(request.user.email)}
      description={text.rejectBody}
      submitLabel={text.reject}
      isDestructive
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/requests/${request.id}/reject`, { method: "POST", body: { reason: reason.trim() } });
        onDone();
      }}
    >
      <TextField id="reject-reason" label={text.reason} value={reason} onChange={setReason} isRequired isMultiline />
    </FormDialog>
  );
}

// Cấp Pro theo email; mở từ một dòng của bảng Người dùng thì email điền sẵn.
// tier MAX: tặng N ngày Pro Max (chạy trên Pro; Pro còn lại được giữ), cũng theo email, cũng có thư báo.
export function GrantDialog({ locale, initialEmail = "", onClose, onDone }: { locale: Locale; initialEmail?: string; onClose: () => void; onDone: (email: string) => void }) {
  const text = proStrings(locale);
  const [tier, setTier] = useState<"PRO" | "MAX">("PRO");
  const [maxDays, setMaxDays] = useState("30");
  const [email, setEmail] = useState(initialEmail);
  const [checkedEmail, setCheckedEmail] = useState(initialEmail.trim());
  const [term, setTerm] = useState<GrantTerm>("7");
  const [date, setDate] = useState("");
  const expiresAt = grantExpiry(term, date);
  // Đang có đơn chờ trả thì tặng lúc này dễ làm người ta thôi trả: nhắc, không chặn.
  const inbox = useResource<InboxPage>(checkedEmail.includes("@") ? `/admin/pro/inbox?${new URLSearchParams({ kind: "ORDER", status: "PENDING", q: checkedEmail, size: "10", page: "1" })}` : null);
  const pending = inbox.data?.items.flatMap((item) => (item.kind === "ORDER" && item.order.user.email.toLowerCase() === checkedEmail.toLowerCase() ? [item.order] : []))[0];
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [notify, setNotify] = useState(true);
  return (
    <FormDialog
      locale={locale}
      title={text.grantTitle}
      description={text.grantBody}
      submitLabel={text.grant}
      onClose={onClose}
      onSubmit={async () => {
        const address = email.trim();
        if (tier === "PRO" && term === "date" && !dateParam(date)) throw new Error(text.grantDate);
        const common = { email: address, note: note.trim() || undefined, message: notify ? message.trim() || undefined : undefined, notify };
        if (tier === "MAX") await api("/admin/pro/grants/max", { method: "POST", body: { ...common, days: toInt(maxDays) } });
        else await api("/admin/pro/grants", { method: "POST", body: { ...common, expiresAt: dateParam(expiresAt) } });
        onDone(address);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="grant-email">{text.email}</Label>
        <Input id="grant-email" type="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => setCheckedEmail(email.trim())} placeholder="ten@gmail.com" className="h-11 md:h-10" />
        {pending && (
          <p role="status" className="flex items-start gap-2 text-ui text-warning">
            <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />
            <span className="min-w-0 wrap-anywhere">{text.grantPending(pending.code, pending.plan, formatVnd(pending.amountVnd))}</span>
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="grant-tier">{text.tierField}</Label>
        <Select value={tier} onValueChange={(value) => setTier(value as "PRO" | "MAX")}>
          <SelectTrigger id="grant-tier" className="h-11 md:h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="PRO">{text.tierPro}</SelectItem>
            <SelectItem value="MAX">{text.tierMax}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {tier === "MAX" ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="grant-max-days">{text.maxDays}</Label>
          <Input id="grant-max-days" type="number" inputMode="numeric" required min={1} max={366} value={maxDays} onChange={(event) => setMaxDays(event.target.value)} className="h-11 tabular-nums md:h-10" />
          <p className="text-meta text-muted-foreground">{text.maxGrantNote}</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="grant-term">{text.grantTerm}</Label>
            <Select value={term} onValueChange={(value) => setTerm(value as GrantTerm)}>
              <SelectTrigger id="grant-term" className="h-11 md:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRANT_TERMS.map((value) => (
                  <SelectItem key={value} value={value}>
                    {text.grantTerms[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {term !== "date" && expiresAt && <p className="text-meta text-muted-foreground tabular-nums">{text.grantUntil(expiresAt.split("-").reverse().join("/"))}</p>}
          </div>
          {term === "date" && <DateField locale={locale} id="grant-expires" label={text.grantDate} value={date} onChange={setDate} />}
        </>
      )}
      <TextField id="grant-note" label={text.note} value={note} onChange={setNote} isMultiline />
      <div className="flex flex-col gap-1.5">
        <label className="flex items-center gap-2 text-ui text-foreground">
          <Checkbox checked={notify} onCheckedChange={(value) => setNotify(value === true)} />
          {text.grantNotify}
        </label>
        {notify && tier === "PRO" && <p className="text-meta text-muted-foreground">{text.grantMailPreview(grantDays(expiresAt))}</p>}
      </div>
      {notify && <TextField id="grant-message" label={text.grantMessage} value={message} onChange={setMessage} isMultiline maxLength={300} />}
    </FormDialog>
  );
}

export function CancelOrderDialog({ locale, order, onClose, onDone }: { locale: Locale; order: PaymentOrder; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  const [reason, setReason] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.cancelTitle(order.code)}
      description={text.cancelBody}
      submitLabel={text.cancel}
      isDestructive
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/orders/${order.code}/cancel`, { method: "POST", body: { reason: reason.trim() } });
        onDone();
      }}
    >
      <TextField id="cancel-reason" label={text.reason} value={reason} onChange={setReason} isRequired isMultiline />
    </FormDialog>
  );
}

// Xác nhận đơn bằng tay (08/12/2026, thay window.confirm): hộp ghi mã đơn, số tiền, người mua; cảnh báo khi SePay chưa
// ghi nhận giao dịch; nút Xác nhận chỉ bật khi đã gõ mã giao dịch ngân hàng (4–100 ký tự), API lưu "manual:<mã>".
export function ConfirmOrderDialog({ locale, order, onClose, onDone }: { locale: Locale; order: PaymentOrder; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  const [bankRef, setBankRef] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.confirmTitle(order.code)}
      description={text.confirmBody}
      submitLabel={text.confirmShort}
      isSubmitDisabled={!canSubmitConfirm(bankRef, false)}
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/orders/${order.code}/confirm`, { method: "POST", body: { bankRef: normalizeBankRef(bankRef) } });
        onDone();
      }}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 border border-border bg-muted/40 px-4 py-3 text-ui">
        <dt className="text-muted-foreground">{text.code}</dt>
        <dd className="font-mono font-semibold tracking-wide">{order.code}</dd>
        <dt className="text-muted-foreground">{text.amount}</dt>
        <dd className="font-semibold tabular-nums">{formatVnd(order.amountVnd)}</dd>
        <dt className="text-muted-foreground">{text.buyer}</dt>
        <dd className="min-w-0">
          <span className="block truncate">{order.user.name ?? order.user.email}</span>
          {order.user.name && <span className="block truncate text-meta text-muted-foreground">{order.user.email}</span>}
        </dd>
      </dl>
      {!order.providerRef && (
        <p role="note" className="flex gap-2 border border-warning/40 bg-warning-bg px-4 py-3 text-ui text-foreground">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>{text.confirmNoFeed}</span>
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirm-bank-ref">{text.bankRef}</Label>
        <Input id="confirm-bank-ref" required autoComplete="off" spellCheck={false} minLength={BANK_REF_MIN} maxLength={BANK_REF_MAX} value={bankRef} onChange={(event) => setBankRef(event.target.value)} aria-describedby="confirm-bank-ref-hint" className="h-11 font-mono md:h-10" />
        <p id="confirm-bank-ref-hint" className="text-meta text-muted-foreground">{text.bankRefHint}</p>
      </div>
    </FormDialog>
  );
}

export function PlansSection({ locale }: { locale: Locale }) {
  const text = proStrings(locale);
  const plans = useResource<ProPlan[]>("/admin/pro/plans");
  const promo = useResource<ProPromo>("/admin/pro/promo");
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div className="xl:col-span-2">
        <MaxLaunchSection locale={locale} />
      </div>
      <section className="flex flex-col gap-3 border border-border bg-card p-5">
        <h2 className="text-subhead text-foreground">{text.plansTitle}</h2>
        <p className="text-desc text-muted-foreground">{text.plansBody}</p>
        {plans.error && <p className="text-ui text-destructive">{plans.error}</p>}
        {plans.data?.map((plan) => <PlanForm key={plan.code} locale={locale} plan={plan} onSaved={plans.reload} />)}
      </section>
      <section className="flex flex-col gap-3 self-start border border-border bg-card p-5">
        <h2 className="text-subhead text-foreground">{text.promoTitle}</h2>
        <p className="text-desc text-muted-foreground">{text.promoBody}</p>
        {promo.error && <p className="text-ui text-destructive">{promo.error}</p>}
        {promo.data && <PromoForm key={JSON.stringify(promo.data)} locale={locale} promo={promo.data} plans={plans.data ?? []} onSaved={promo.reload} />}
      </section>
    </div>
  );
}

// Số nguyên dương từ ô nhập; NaN khi sai.
function toInt(value: string) {
  const number = Number(value);
  return Number.isInteger(number) ? number : Number.NaN;
}

function useSave(text: ProStrings) {
  const [state, setState] = useState<{ isBusy: boolean; message: string | null; isError: boolean }>({ isBusy: false, message: null, isError: false });
  async function run(action: () => Promise<void>) {
    setState({ isBusy: true, message: null, isError: false });
    try {
      await action();
      setState({ isBusy: false, message: text.saved, isError: false });
    } catch (cause) {
      setState({ isBusy: false, message: errorMessage(cause), isError: true });
    }
  }
  return { ...state, run, fail: (message: string) => setState({ isBusy: false, message, isError: true }) };
}

function SaveStatus({ message, isError }: { message: string | null; isError: boolean }) {
  if (!message) return null;
  return (
    <p role={isError ? "alert" : "status"} className={cn("text-ui", isError ? "text-destructive" : "text-success")}>
      {message}
    </p>
  );
}

function PlanForm({ locale, plan, onSaved }: { locale: Locale; plan: ProPlan; onSaved: () => void }) {
  const text = proStrings(locale);
  const [nameVi, setNameVi] = useState(plan.nameVi);
  const [nameEn, setNameEn] = useState(plan.nameEn);
  const [price, setPrice] = useState(String(plan.priceVnd));
  const [months, setMonths] = useState(String(plan.months));
  const [active, setActive] = useState(plan.active);
  const save = useSave(text);
  const id = `plan-${plan.code}`;
  const isDayPlan = (plan.days ?? 0) > 0;
  // Đã hẹn đổi giá hay ngừng bán: ô "Đang bán" vẫn bật sau ngày đó, dòng này nói vì sao gói không còn trên trang giá.
  const change = planChangeLine(plan, locale);

  return (
    <form
      className="flex flex-col gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const priceVnd = toInt(price);
        // Gói theo ngày: API giữ nguyên thời hạn (months 0), form không gửi số tháng nào khác.
        const monthCount = isDayPlan ? 0 : toInt(months);
        if (!(priceVnd > 0) || !(isDayPlan || monthCount > 0)) return save.fail(text.invalidNumber);
        void save.run(async () => {
          await api(`/admin/pro/plans/${plan.code}`, { method: "PUT", body: { code: plan.code, nameVi: nameVi.trim(), nameEn: nameEn.trim(), priceVnd, months: monthCount, active } });
          onSaved();
        });
      }}
    >
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-ui font-semibold">{plan.code}</span>
        <span className="text-meta text-muted-foreground tabular-nums">{formatVnd(plan.priceVnd)} · {plan.lifetime ? text.lifetime : (plan.days ?? 0) > 0 ? text.days(plan.days!) : text.months(plan.months)}</span>
      </p>
      {change && <p className="text-meta text-muted-foreground tabular-nums">{change}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={`${id}-vi`} label={text.nameVi} value={nameVi} onChange={setNameVi} isRequired maxLength={80} />
        <TextField id={`${id}-en`} label={text.nameEn} value={nameEn} onChange={setNameEn} isRequired maxLength={80} />
        <NumberField id={`${id}-price`} label={text.price} value={price} onChange={setPrice} min={1000} />
        {plan.lifetime || isDayPlan ? <p className="self-end pb-2 text-meta text-muted-foreground">{plan.lifetime ? text.lifetimeNote : text.daysNote(plan.days!)}</p> : <NumberField id={`${id}-months`} label={text.monthsLabel} value={months} onChange={setMonths} min={1} max={36} />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-ui text-foreground">
          <Checkbox checked={active} onCheckedChange={(value) => setActive(value === true)} />
          {text.active}
        </label>
        <Button type="submit" size="sm" disabled={save.isBusy}>
          {text.save}
        </Button>
      </div>
      <SaveStatus message={save.message} isError={save.isError} />
    </form>
  );
}

function NumberField({ id, label, value, onChange, min, max }: { id: string; label: string; value: string; onChange: (value: string) => void; min?: number; max?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="numeric" required min={min} max={max} value={value} onChange={(event) => onChange(event.target.value)} className="h-11 tabular-nums md:h-10" />
    </div>
  );
}

function PromoForm({ locale, promo, plans, onSaved }: { locale: Locale; promo: ProPromo; plans: ProPlan[]; onSaved: () => void }) {
  const text = proStrings(locale);
  const [planCode, setPlanCode] = useState(promo.planCode);
  const [price, setPrice] = useState(String(promo.priceVnd));
  const [cap, setCap] = useState(String(promo.cap));
  const [startsOn, setStartsOn] = useState(promo.startsOn ?? "");
  const [endsAt, setEndsAt] = useState(promo.endsAt ?? "");
  const [active, setActive] = useState(promo.active);
  const save = useSave(text);
  const codes = plans.length ? plans.map((plan) => plan.code) : [promo.planCode];

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const priceVnd = toInt(price);
        const capCount = toInt(cap);
        if (!(priceVnd > 0) || !(capCount >= 0)) return save.fail(text.invalidNumber);
        void save.run(async () => {
          await api("/admin/pro/promo", { method: "PUT", body: { planCode, priceVnd, cap: capCount, startsOn: dateParam(startsOn) ?? null, endsAt: dateParam(endsAt) ?? null, active } });
          onSaved();
        });
      }}
    >
      <p className="text-ui font-semibold text-primary tabular-nums">{text.promoCount(promo.confirmedCount, promo.cap, promo.remaining)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>{text.promoPlan}</Label>
          <Select value={planCode} onValueChange={setPlanCode}>
            <SelectTrigger aria-label={text.promoPlan} className="h-11 w-full md:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {codes.map((code) => (
                <SelectItem key={code} value={code}>
                  {code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <NumberField id="promo-price" label={text.promoPrice} value={price} onChange={setPrice} min={1000} />
        <NumberField id="promo-cap" label={text.cap} value={cap} onChange={setCap} min={0} />
        <DateField locale={locale} id="promo-starts" label={text.startsOn} value={startsOn} onChange={setStartsOn} />
        <DateField locale={locale} id="promo-ends" label={text.endsAt} value={endsAt} onChange={setEndsAt} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-ui text-foreground">
          <Checkbox checked={active} onCheckedChange={(value) => setActive(value === true)} />
          {text.promoActive}
        </label>
        <Button type="submit" size="sm" disabled={save.isBusy}>
          {text.save}
        </Button>
      </div>
      <SaveStatus message={save.message} isError={save.isError} />
    </form>
  );
}
