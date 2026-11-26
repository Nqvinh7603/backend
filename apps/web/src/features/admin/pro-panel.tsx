"use client";

import { Check, ExternalLink, History, Search, UserMinus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type OrderStatus, type PaymentOrder, type ProMember, type ProPlan, type ProPromo, type ProRequest, type ProRequestStatus, type ProUser } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DateField, FormDialog, RevokeDialog, TextField, ViewHistoryDialog } from "./pro-dialogs";
import { dateParam, formatDate, formatVnd, withQuery } from "./pro-format";
import { proStrings, type ProStrings } from "./pro-strings";
import { canManagePro, type Actor } from "./rbac";
import { LoadError, TableSkeleton } from "./list-states";
import { useCursorList } from "./use-cursor-list";
import { errorMessage, useResource } from "./use-resource";

type Section = "requests" | "members" | "orders" | "plans";
const SECTIONS: Section[] = ["requests", "members", "orders", "plans"];
const REQUEST_FILTERS: (ProRequestStatus | "ALL")[] = ["PENDING", "APPROVED", "REJECTED", "ALL"];
const ORDER_FILTERS: (OrderStatus | "ALL")[] = ["PAID_CLAIMED", "PENDING", "CONFIRMED", "EXPIRED", "CANCELLED", "ALL"];

// Tab Pro của khu quản trị (quyền members.approve): yêu cầu mở Pro, thành viên Pro, đơn thanh toán VietQR, gói và ưu đãi.
// Luật hạng (chỉ người xếp dưới mình, không phải chính mình) chép từ API để tắt nút vô dụng; server vẫn kiểm lại.
export function ProPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = proStrings(locale);
  const [section, setSection] = useState<Section>("requests");
  return (
    <div className="flex flex-col gap-4">
      <FilterButtons items={SECTIONS} value={section} onChange={setSection} label={(item) => text.sections[item]} />
      {section === "requests" && <RequestsSection locale={locale} actor={actor} />}
      {section === "members" && <MembersSection locale={locale} actor={actor} />}
      {section === "orders" && <OrdersSection locale={locale} />}
      {section === "plans" && <PlansSection locale={locale} />}
    </div>
  );
}

export function FilterButtons<T extends string>({ items, value, onChange, label }: { items: readonly T[]; value: T; onChange: (value: T) => void; label: (item: T) => string }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {items.map((item) => (
        <button key={item} type="button" role="tab" aria-selected={item === value} onClick={() => onChange(item)} className={cn("h-9 cursor-pointer px-3.5 text-ui font-medium transition-colors", item === value ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
          {label(item)}
        </button>
      ))}
    </div>
  );
}

// Ô tìm theo email: gửi khi bấm Tìm / Enter, để không gọi API theo từng phím.
function SearchBox({ text, onSearch }: { text: ProStrings; onSearch: (query: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      role="search"
      className="flex w-full max-w-sm gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(value.trim());
      }}
    >
      <Input type="search" aria-label={text.search} placeholder={text.search} value={value} onChange={(event) => setValue(event.target.value)} className="h-10" />
      <Button type="submit" variant="outline" className="h-10">
        <Search />
        {text.searchButton}
      </Button>
    </form>
  );
}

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

function MoreButton({ cursor, isLoading, onMore, label }: { cursor: string | null; isLoading: boolean; onMore: () => void; label: string }) {
  if (!cursor) return null;
  return (
    <Button variant="outline" className="self-start" disabled={isLoading} onClick={onMore}>
      {label}
    </Button>
  );
}

function RequestsSection({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = proStrings(locale);
  const [status, setStatus] = useState<ProRequestStatus | "ALL">("PENDING");
  const [query, setQuery] = useState("");
  const list = useCursorList<ProRequest>((cursor) => withQuery("/admin/pro/requests", { status, q: query, cursor }));
  const [dialog, setDialog] = useState<{ kind: "approve" | "reject"; request: ProRequest } | null>(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterButtons items={REQUEST_FILTERS} value={status} onChange={setStatus} label={(item) => text.requestStatus[item]} />
        <SearchBox text={text} onSearch={setQuery} />
      </div>
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyRequests} loading={text.loading} />
      {list.items && list.items.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {list.items.map((request) => {
            const allowed = canManagePro(actor, request.user);
            return (
              <li key={request.id} className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <UserCell user={request.user} />
                    <span className="text-meta text-muted-foreground tabular-nums">
                      {text.requested} {formatDate(locale, request.createdAt, true)}
                    </span>
                    <StatusText status={request.status} label={text.requestStatus[request.status]} />
                  </div>
                  {request.goal && (
                    <p className="mt-2 text-desc whitespace-pre-line text-foreground">
                      <span className="text-label text-muted-foreground">{text.goal}: </span>
                      {request.goal}
                    </p>
                  )}
                  {request.profileUrl && (
                    <a href={request.profileUrl} target="_blank" rel="noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-meta font-medium text-primary hover:underline">
                      <ExternalLink className="size-3.5" />
                      {request.profileUrl}
                    </a>
                  )}
                  {request.decidedAt && (
                    <p className="mt-1 text-meta text-muted-foreground">
                      {text.decided(request.decidedByEmail, formatDate(locale, request.decidedAt, true))}
                      {request.decisionNote && ` · “${request.decisionNote}”`}
                    </p>
                  )}
                </div>
                {request.status === "PENDING" && (
                  <div className="flex flex-wrap items-start gap-2 lg:justify-end" title={allowed ? undefined : request.user.id === actor.id ? text.self : text.noRight}>
                    <Button size="sm" disabled={!allowed} onClick={() => setDialog({ kind: "approve", request })}>
                      <Check />
                      {text.approve}
                    </Button>
                    <Button size="sm" variant="outline" disabled={!allowed} onClick={() => setDialog({ kind: "reject", request })}>
                      <X />
                      {text.reject}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <MoreButton cursor={list.cursor} isLoading={list.isLoading} onMore={list.more} label={text.more} />
      {dialog?.kind === "approve" && <ApproveDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={list.reload} />}
      {dialog?.kind === "reject" && <RejectDialog locale={locale} request={dialog.request} onClose={() => setDialog(null)} onDone={list.reload} />}
    </>
  );
}

function StatusText({ status, label }: { status: string; label: string }) {
  const tone = status === "PENDING" || status === "PAID_CLAIMED" ? "text-warning" : status === "APPROVED" || status === "CONFIRMED" ? "text-success" : status === "REJECTED" ? "text-destructive" : "text-muted-foreground";
  return <span className={cn("text-meta font-semibold", tone)}>{label}</span>;
}

function ApproveDialog({ locale, request, onClose, onDone }: { locale: Locale; request: ProRequest; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  const [expiresAt, setExpiresAt] = useState("");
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
      <DateField id="approve-expires" label={text.expiresAt} value={expiresAt} onChange={setExpiresAt} />
      <TextField id="approve-note" label={text.note} value={note} onChange={setNote} isMultiline />
    </FormDialog>
  );
}

function RejectDialog({ locale, request, onClose, onDone }: { locale: Locale; request: ProRequest; onClose: () => void; onDone: () => void }) {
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

function MembersSection({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = proStrings(locale);
  const [query, setQuery] = useState("");
  const list = useCursorList<ProMember>((cursor) => withQuery("/admin/pro/members", { q: query, cursor }));
  const [dialog, setDialog] = useState<{ kind: "grant" } | { kind: "views" | "revoke"; user: ProUser } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchBox text={text} onSearch={setQuery} />
        <Button onClick={() => setDialog({ kind: "grant" })}>{text.grant}</Button>
      </div>
      {notice && <p className="bg-success-bg px-4 py-3 text-ui text-success">{notice}</p>}
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyMembers} loading={text.loading} />
      {list.items && list.items.length > 0 && (
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.email}</TableHead>
                <TableHead>{text.started}</TableHead>
                <TableHead>{text.expires}</TableHead>
                <TableHead>{text.grantedBy}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((member) => {
                const allowed = canManagePro(actor, member.user);
                return (
                  <TableRow key={member.id}>
                    <TableCell className="max-w-72 pl-5">
                      <UserCell user={member.user} />
                      {member.note && <p className="truncate text-meta text-muted-foreground" title={member.note}>“{member.note}”</p>}
                    </TableCell>
                    <TableCell className="text-meta tabular-nums">
                      {formatDate(locale, member.startsAt)}
                      <span className="block text-muted-foreground">{text.source[member.source]}</span>
                    </TableCell>
                    <TableCell className="text-meta tabular-nums">{member.expiresAt ? formatDate(locale, member.expiresAt) : text.never}</TableCell>
                    <TableCell className="text-meta text-muted-foreground">{member.grantedByEmail ?? "—"}</TableCell>
                    <TableCell className="pr-5">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "views", user: member.user })}>
                          <History />
                          {text.views}
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" disabled={!allowed} title={allowed ? undefined : text.noRight} onClick={() => setDialog({ kind: "revoke", user: member.user })}>
                          <UserMinus />
                          {text.revoke}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <MoreButton cursor={list.cursor} isLoading={list.isLoading} onMore={list.more} label={text.more} />
      {dialog?.kind === "grant" && (
        <GrantDialog
          locale={locale}
          onClose={() => setDialog(null)}
          onDone={(email) => {
            setNotice(text.granted(email));
            list.reload();
          }}
        />
      )}
      {dialog?.kind === "views" && <ViewHistoryDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === "revoke" && <RevokeDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} onDone={list.reload} />}
    </>
  );
}

function GrantDialog({ locale, onClose, onDone }: { locale: Locale; onClose: () => void; onDone: (email: string) => void }) {
  const text = proStrings(locale);
  const [email, setEmail] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [note, setNote] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.grantTitle}
      description={text.grantBody}
      submitLabel={text.grant}
      onClose={onClose}
      onSubmit={async () => {
        const address = email.trim();
        await api("/admin/pro/grants", { method: "POST", body: { email: address, expiresAt: dateParam(expiresAt), note: note.trim() || undefined } });
        onDone(address);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="grant-email">{text.email}</Label>
        <Input id="grant-email" type="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ten@gmail.com" className="h-11 md:h-10" />
      </div>
      <DateField id="grant-expires" label={text.expiresAt} value={expiresAt} onChange={setExpiresAt} />
      <TextField id="grant-note" label={text.note} value={note} onChange={setNote} isMultiline />
    </FormDialog>
  );
}

function OrdersSection({ locale }: { locale: Locale }) {
  const text = proStrings(locale);
  const [status, setStatus] = useState<OrderStatus | "ALL">("PAID_CLAIMED");
  const [query, setQuery] = useState("");
  const list = useCursorList<PaymentOrder>((cursor) => withQuery("/admin/pro/orders", { status, q: query, cursor }));
  const [cancelling, setCancelling] = useState<PaymentOrder | null>(null);

  async function confirm(order: PaymentOrder) {
    if (!window.confirm(text.confirmPrompt(order.code, formatVnd(order.amountVnd)))) return;
    try {
      const updated = await api<PaymentOrder | undefined>(`/admin/pro/orders/${order.code}/confirm`, { method: "POST" });
      list.setItems((items) => items?.map((item) => (item.code === order.code ? { ...item, ...(updated ?? {}), status: "CONFIRMED" } : item)) ?? null);
    } catch (cause) {
      list.setError(errorMessage(cause));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterButtons items={ORDER_FILTERS} value={status} onChange={setStatus} label={(item) => text.orderStatus[item]} />
        <SearchBox text={text} onSearch={setQuery} />
      </div>
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyOrders} loading={text.loading} />
      {list.items && list.items.length > 0 && (
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.code}</TableHead>
                <TableHead>{text.user}</TableHead>
                <TableHead>{text.plan}</TableHead>
                <TableHead className="text-right">{text.amount}</TableHead>
                <TableHead>{text.created}</TableHead>
                <TableHead>{text.status}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((order) => {
                const isOpen = order.status === "PENDING" || order.status === "PAID_CLAIMED";
                return (
                  <TableRow key={order.code} className={cn(order.status === "PAID_CLAIMED" && "bg-warning-bg hover:bg-warning-bg")}>
                    <TableCell className="pl-5 font-mono text-ui font-semibold tracking-wide">{order.code}</TableCell>
                    <TableCell className="max-w-56">
                      <UserCell user={order.user} />
                    </TableCell>
                    <TableCell className="text-meta">
                      {order.plan}
                      <span className="block text-muted-foreground">{text.months(order.months)}</span>
                    </TableCell>
                    <TableCell className="text-right text-ui font-semibold tabular-nums">
                      {formatVnd(order.amountVnd)}
                      {order.promo && <span className="block text-meta font-medium text-primary">{text.promo}</span>}
                    </TableCell>
                    <TableCell className="text-meta text-muted-foreground tabular-nums">{formatDate(locale, order.createdAt, true)}</TableCell>
                    <TableCell className="text-meta">
                      <StatusText status={order.status} label={text.orderStatus[order.status]} />
                      {order.claimedAt && order.status === "PAID_CLAIMED" && <span className="block text-muted-foreground">{text.claimedAt(formatDate(locale, order.claimedAt, true))}</span>}
                      {order.confirmedAt && <span className="block text-muted-foreground">{text.confirmedAt(formatDate(locale, order.confirmedAt, true))}</span>}
                      {order.cancelReason && <span className="block text-muted-foreground">“{order.cancelReason}”</span>}
                    </TableCell>
                    <TableCell className="pr-5">
                      {isOpen && (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={() => confirm(order)} title={text.confirm}>
                            <Check />
                            {text.confirmShort}
                          </Button>
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelling(order)}>
                            {text.cancel}
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <MoreButton cursor={list.cursor} isLoading={list.isLoading} onMore={list.more} label={text.more} />
      {cancelling && <CancelOrderDialog locale={locale} order={cancelling} onClose={() => setCancelling(null)} onDone={list.reload} />}
    </>
  );
}

function CancelOrderDialog({ locale, order, onClose, onDone }: { locale: Locale; order: PaymentOrder; onClose: () => void; onDone: () => void }) {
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

function PlansSection({ locale }: { locale: Locale }) {
  const text = proStrings(locale);
  const plans = useResource<ProPlan[]>("/admin/pro/plans");
  const promo = useResource<ProPromo>("/admin/pro/promo");
  return (
    <div className="grid gap-5 xl:grid-cols-2">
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

  return (
    <form
      className="flex flex-col gap-3 border-t border-border pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        const priceVnd = toInt(price);
        const monthCount = toInt(months);
        if (!(priceVnd > 0) || !(monthCount > 0)) return save.fail(text.invalidNumber);
        void save.run(async () => {
          await api(`/admin/pro/plans/${plan.code}`, { method: "PUT", body: { code: plan.code, nameVi: nameVi.trim(), nameEn: nameEn.trim(), priceVnd, months: monthCount, active } });
          onSaved();
        });
      }}
    >
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-ui font-semibold">{plan.code}</span>
        <span className="text-meta text-muted-foreground tabular-nums">{formatVnd(plan.priceVnd)} · {text.months(plan.months)}</span>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField id={`${id}-vi`} label={text.nameVi} value={nameVi} onChange={setNameVi} isRequired maxLength={80} />
        <TextField id={`${id}-en`} label={text.nameEn} value={nameEn} onChange={setNameEn} isRequired maxLength={80} />
        <NumberField id={`${id}-price`} label={text.price} value={price} onChange={setPrice} min={1000} />
        <NumberField id={`${id}-months`} label={text.monthsLabel} value={months} onChange={setMonths} min={1} max={36} />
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
          await api("/admin/pro/promo", { method: "PUT", body: { planCode, priceVnd, cap: capCount, endsAt: dateParam(endsAt) ?? null, active } });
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
        <DateField id="promo-ends" label={text.endsAt} value={endsAt} onChange={setEndsAt} />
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
