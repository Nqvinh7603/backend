"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminVoucher, type Page, type ProPlan } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { EmptyRow, SkeletonRows, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { DateField, Field, FormDialog } from "./pro-dialogs";
import { formatDate, formatVnd } from "./pro-format";
import { PAGE_DEFAULTS, pagingQuery, readPaging } from "./table-state";
import { usePagedList } from "./use-paged-list";
import { errorMessage, useResource } from "./use-resource";
import { voucherBody, voucherState, type DraftError, type VoucherDraft, type VoucherState } from "./voucher-form";

const strings = {
  vi: {
    create: "Tạo mã",
    empty: "Chưa có mã giảm giá nào.",
    columns: { code: "Mã", discount: "Giảm", plans: "Gói", window: "Thời hạn", uses: "Đã dùng", status: "Trạng thái" },
    allPlans: "Mọi gói",
    noEnd: "Không hết hạn",
    from: (date: string) => `từ ${date}`,
    until: (date: string) => `đến ${date}`,
    uses: (used: number, max: number | null) => (max == null ? `${used}` : `${used} / ${max}`),
    by: (email: string) => `tạo bởi ${email}`,
    state: { active: "Đang dùng", scheduled: "Chưa tới ngày", expired: "Hết hạn", usedUp: "Hết lượt", off: "Đã tắt" } satisfies Record<VoucherState, string>,
    deactivate: "Tắt",
    confirmDeactivate: (code: string) => `Tắt mã ${code}? Người dùng sẽ không nhập được mã này nữa; đơn đã tạo giữ nguyên giá.`,
    dialogTitle: "Tạo mã giảm giá",
    dialogBody: "Mỗi thành viên dùng một mã một lần. Giá sau giảm không dưới 1.000đ, và không cộng dồn với ưu đãi ra mắt: đơn lấy giá thấp hơn.",
    code: "Mã (4–16 chữ in hoa hoặc số)",
    kind: "Kiểu giảm",
    percent: "Phần trăm",
    amount: "Số tiền",
    percentValue: "Giảm bao nhiêu % (5–90)",
    amountValue: "Giảm bao nhiêu đồng (≥ 1.000)",
    plans: "Gói áp dụng (bỏ trống = mọi gói)",
    startsAt: "Bắt đầu (tuỳ chọn)",
    endsAt: "Kết thúc (tuỳ chọn, hết ngày)",
    max: "Tổng lượt dùng tối đa (tuỳ chọn)",
    errors: { code: "Mã phải gồm 4–16 chữ cái in hoa hoặc số.", percent: "Phần trăm giảm phải từ 5 đến 90.", amount: "Số tiền giảm phải từ 1.000đ.", window: "Ngày kết thúc phải sau ngày bắt đầu.", max: "Lượt dùng tối đa phải từ 1." } satisfies Record<DraftError, string>,
  },
  en: {
    create: "New code",
    empty: "No discount codes yet.",
    columns: { code: "Code", discount: "Discount", plans: "Plans", window: "Valid", uses: "Used", status: "Status" },
    allPlans: "All plans",
    noEnd: "No end date",
    from: (date: string) => `from ${date}`,
    until: (date: string) => `until ${date}`,
    uses: (used: number, max: number | null) => (max == null ? `${used}` : `${used} / ${max}`),
    by: (email: string) => `by ${email}`,
    state: { active: "Active", scheduled: "Not started", expired: "Expired", usedUp: "Used up", off: "Off" } satisfies Record<VoucherState, string>,
    deactivate: "Turn off",
    confirmDeactivate: (code: string) => `Turn off ${code}? Members can no longer enter it; orders already created keep their price.`,
    dialogTitle: "New discount code",
    dialogBody: "Each member can use a code once. The price never drops below 1,000đ, and codes do not stack with the launch promo: the order takes the lower price.",
    code: "Code (4–16 capital letters or digits)",
    kind: "Discount type",
    percent: "Percent",
    amount: "Amount",
    percentValue: "Percent off (5–90)",
    amountValue: "Amount off in VND (≥ 1,000)",
    plans: "Plans (none ticked = all plans)",
    startsAt: "Starts (optional)",
    endsAt: "Ends (optional, end of day)",
    max: "Total uses (optional)",
    errors: { code: "Codes are 4–16 capital letters or digits.", percent: "Percent off must be 5 to 90.", amount: "Amount off must be at least 1,000đ.", window: "The end date must be after the start date.", max: "Total uses must be at least 1." } satisfies Record<DraftError, string>,
  },
};

const COLUMNS = 7;

const STATE_TONE: Record<VoucherState, string> = { active: "text-success", scheduled: "text-foreground", expired: "text-muted-foreground", usedUp: "text-warning", off: "text-muted-foreground" };

// Tab Thanh toán › Mã giảm giá: bảng mã (mới nhất trước) với số lượt đã dùng, nút Tạo mã (hộp thoại) và Tắt. Mã không bao
// giờ bị xoá nên bảng phân trang ?page=&size= như bảng Người dùng.
export function VouchersSection({ locale }: { locale: Locale }) {
  const text = strings[locale];
  const [params, setParams] = useUrlParams();
  const paging = readPaging(params);
  const list = usePagedList<Page<AdminVoucher>>(`/admin/pro/vouchers?${new URLSearchParams(pagingQuery(paging))}`, paging, setParams, PAGE_DEFAULTS);
  const page = list.data;
  const plans = useResource<ProPlan[]>("/admin/pro/plans");
  const [isCreating, setCreating] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  async function deactivate(voucher: AdminVoucher) {
    if (!window.confirm(text.confirmDeactivate(voucher.code))) return;
    try {
      await api(`/admin/pro/vouchers/${voucher.id}/deactivate`, { method: "POST" });
      setRowError(null);
      list.reload();
    } catch (cause) {
      setRowError(errorMessage(cause));
    }
  }

  return (
    <>
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus />
          {text.create}
        </Button>
      </div>
      {rowError && (
        <p role="alert" className="text-ui text-destructive">
          {rowError}
        </p>
      )}
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      <div className="border border-border bg-card">
          <Table>
            <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">{text.columns.code}</TableHead>
                <TableHead>{text.columns.discount}</TableHead>
                <TableHead>{text.columns.plans}</TableHead>
                <TableHead>{text.columns.window}</TableHead>
                <TableHead className="text-right">{text.columns.uses}</TableHead>
                <TableHead>{text.columns.status}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && page && "opacity-60")}>
              {!page && !list.error && <SkeletonRows columns={COLUMNS} rows={4} />}
              {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={text.empty} />}
              {page?.items.map((voucher) => {
                const state = voucherState(voucher);
                return (
                  <TableRow key={voucher.id}>
                    <TableCell className="pl-5">
                      <span className="block font-mono text-ui font-semibold tracking-wide">{voucher.code}</span>
                      <span className="block text-meta text-muted-foreground">
                        {formatDate(locale, voucher.createdAt)}
                        {voucher.createdBy && ` · ${text.by(voucher.createdBy.email)}`}
                      </span>
                    </TableCell>
                    <TableCell className="text-ui font-semibold tabular-nums">{voucher.percentOff != null ? `−${voucher.percentOff}%` : `−${formatVnd(voucher.amountOffVnd ?? 0)}`}</TableCell>
                    <TableCell className="text-meta">{voucher.planCodes?.length ? voucher.planCodes.join(", ") : <span className="text-muted-foreground">{text.allPlans}</span>}</TableCell>
                    <TableCell className="text-meta whitespace-normal tabular-nums">
                      {voucher.startsAt && <span className="block">{text.from(formatDate(locale, voucher.startsAt))}</span>}
                      <span className={cn("block", !voucher.endsAt && "text-muted-foreground")}>{voucher.endsAt ? text.until(formatDate(locale, voucher.endsAt)) : text.noEnd}</span>
                    </TableCell>
                    <TableCell className="text-right text-ui tabular-nums">{text.uses(voucher.redemptions, voucher.maxRedemptions)}</TableCell>
                    <TableCell className={cn("text-meta font-medium", STATE_TONE[state])}>{text.state[state]}</TableCell>
                    <TableCell className="pr-5 text-right">
                      {voucher.active && (
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deactivate(voucher)}>
                          {text.deactivate}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
      </div>
      {page && <UrlTablePagination locale={locale} paging={paging} shown={page.items.length} total={page.total} setParams={setParams} defaults={PAGE_DEFAULTS} />}
      {isCreating && <CreateVoucherDialog locale={locale} plans={plans.data ?? []} onClose={() => setCreating(false)} onCreated={list.reload} />}
    </>
  );
}

const EMPTY: VoucherDraft = { code: "", kind: "percent", value: "", planCodes: [], startsAt: "", endsAt: "", maxRedemptions: "" };

function CreateVoucherDialog({ locale, plans, onClose, onCreated }: { locale: Locale; plans: ProPlan[]; onClose: () => void; onCreated: () => void }) {
  const text = strings[locale];
  const [draft, setDraft] = useState<VoucherDraft>(EMPTY);
  const set = (patch: Partial<VoucherDraft>) => setDraft((value) => ({ ...value, ...patch }));

  return (
    <FormDialog
      locale={locale}
      title={text.dialogTitle}
      description={text.dialogBody}
      submitLabel={text.create}
      onClose={onClose}
      onSubmit={async () => {
        const result = voucherBody(draft);
        if ("error" in result) throw new Error(text.errors[result.error]);
        await api("/admin/pro/vouchers", { method: "POST", body: result.body });
        onCreated();
      }}
    >
      <Field id="voucher-code" label={text.code}>
        <Input id="voucher-code" required maxLength={16} value={draft.code} onChange={(event) => set({ code: event.target.value.toUpperCase() })} className="h-11 font-mono tracking-wide uppercase md:h-10" />
      </Field>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-ui font-medium text-foreground">{text.kind}</legend>
        <div className="flex gap-4">
          {(["percent", "amount"] as const).map((kind) => (
            <label key={kind} className="flex items-center gap-2 text-ui text-foreground">
              <input type="radio" name="voucher-kind" className="size-4 accent-primary" checked={draft.kind === kind} onChange={() => set({ kind })} />
              {text[kind]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field id="voucher-value" label={draft.kind === "percent" ? text.percentValue : text.amountValue}>
        <Input id="voucher-value" type="number" inputMode="numeric" required min={draft.kind === "percent" ? 5 : 1000} max={draft.kind === "percent" ? 90 : undefined} value={draft.value} onChange={(event) => set({ value: event.target.value })} className="h-11 tabular-nums md:h-10" />
      </Field>
      {plans.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-ui font-medium text-foreground">{text.plans}</legend>
          {plans.map((plan) => (
            <label key={plan.code} className="flex items-center gap-2 text-ui text-foreground">
              <Checkbox checked={draft.planCodes.includes(plan.code)} onCheckedChange={(value) => set({ planCodes: value === true ? [...draft.planCodes, plan.code] : draft.planCodes.filter((code) => code !== plan.code) })} />
              <span className="font-mono">{plan.code}</span>
              <span className="text-muted-foreground">{locale === "vi" ? plan.nameVi : plan.nameEn}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField locale={locale} id="voucher-start" label={text.startsAt} value={draft.startsAt} onChange={(startsAt) => set({ startsAt })} />
        <DateField locale={locale} id="voucher-end" label={text.endsAt} value={draft.endsAt} onChange={(endsAt) => set({ endsAt })} />
      </div>
      <Field id="voucher-max" label={text.max}>
        <Input id="voucher-max" type="number" inputMode="numeric" min={1} value={draft.maxRedemptions} onChange={(event) => set({ maxRedemptions: event.target.value })} className="h-11 tabular-nums md:h-10" />
      </Field>
    </FormDialog>
  );
}
