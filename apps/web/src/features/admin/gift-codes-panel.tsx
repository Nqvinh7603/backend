"use client";

import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminGiftCode, type Page } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { copyText } from "@/lib/use-copy";
import type { ParamPatch } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { EmptyRow, SkeletonRows, TablePagination } from "./data-table";
import { EMPTY_GIFT, giftBody, giftLink, giftState, paidRate, type GiftDraft, type GiftDraftError, type GiftState } from "./gift-form";
import { LoadError } from "./list-states";
import { DateField, Field, FormDialog } from "./pro-dialogs";
import { formatDate } from "./pro-format";
import { DEFAULT_PAGE_SIZE, pagingQuery, type Paging } from "./table-state";
import { usePagedList } from "./use-paged-list";
import { errorMessage } from "./use-resource";

const strings = {
  vi: {
    title: "Mã tặng Pro",
    lead: "Tặng ngày Pro qua bài đăng. Mã chỉ mở Pro khi người nhận học đủ số câu hoặc bài trong 7 ngày (đọc câu hỏi, chạy code, thử thách hôm nay; server tự ghi, mỗi câu/bài một lần); quá hạn thì suất được trả lại.",
    create: "Tạo mã tặng",
    empty: "Chưa có mã tặng Pro nào.",
    columns: { code: "Mã", gift: "Quà", window: "Thời hạn", slots: "Suất", funnel: "Giữ chỗ / mở / hết hạn", paid: "Trả phí sau", status: "Trạng thái" },
    days: (days: number) => `${days} ngày Pro`,
    maxDays: (days: number) => `${days} ngày Pro Max`,
    tierField: "Tặng gói",
    tierPro: "Pro",
    tierMax: "Pro Max · Thực chiến (Pro còn lại được giữ)",
    unlock: (cards: number) => (cards === 0 ? "mở ngay" : `sau ${cards} câu hoặc bài`),
    newOnly: "chỉ người chưa từng có Pro",
    noEnd: "Không hết hạn",
    from: (date: string) => `từ ${date}`,
    until: (date: string) => `đến ${date}`,
    slots: (taken: number, max: number) => `${taken} / ${max}`,
    left: (left: number) => `còn ${left}`,
    funnel: (reserved: number, unlocked: number, expired: number) => `${reserved} / ${unlocked} / ${expired}`,
    rate: (rate: number) => `${rate}% người đã mở`,
    by: (email: string) => `tạo bởi ${email}`,
    state: { active: "Đang dùng", scheduled: "Chưa tới ngày", expired: "Hết hạn", full: "Hết suất", off: "Đã tắt" } satisfies Record<GiftState, string>,
    copy: "Chép link",
    copied: "Đã chép",
    deactivate: "Tắt",
    confirmDeactivate: (code: string) => `Tắt mã ${code}? Người mới không nhập được nữa; ai đang giữ chỗ vẫn mở được Pro khi học đủ.`,
    dialogTitle: "Tạo mã tặng Pro",
    dialogBody: "Mỗi người dùng một mã một lần. Pro cộng sau kỳ Pro đang có (nếu có).",
    code: "Mã (4–20 chữ in hoa hoặc số)",
    daysField: "Số ngày Pro",
    max: "Số suất",
    unlockField: "Mở sau bao nhiêu câu hoặc bài (0 = mở ngay)",
    validFrom: "Bắt đầu (tuỳ chọn)",
    validUntil: "Kết thúc (tuỳ chọn, hết ngày)",
    newOnlyField: "Chỉ người chưa từng có Pro",
    campaign: "Chiến dịch (VD: Threads 13/12)",
    note: "Ghi chú nội bộ (tuỳ chọn)",
    errors: { code: "Mã phải gồm 4–20 chữ cái in hoa hoặc số.", days: "Số ngày từ 1 đến 366.", max: "Số suất từ 1 đến 100.000.", unlock: "Số câu từ 0 đến 200.", window: "Ngày kết thúc phải sau ngày bắt đầu." } satisfies Record<GiftDraftError, string>,
  },
  en: {
    title: "Pro gift codes",
    lead: "Give Pro days through posts. A code only turns Pro on once the member does enough questions or exercises within 7 days (question reads, code runs, the daily challenge; recorded by the server, each once); otherwise the slot comes back.",
    create: "New gift code",
    empty: "No Pro gift codes yet.",
    columns: { code: "Code", gift: "Gift", window: "Valid", slots: "Slots", funnel: "Held / unlocked / expired", paid: "Paid later", status: "Status" },
    days: (days: number) => `${days} days of Pro`,
    maxDays: (days: number) => `${days} days of Pro Max`,
    tierField: "Gives",
    tierPro: "Pro",
    tierMax: "Pro Max (remaining Pro is kept)",
    unlock: (cards: number) => (cards === 0 ? "instant" : `after ${cards} questions or exercises`),
    newOnly: "members who never had Pro",
    noEnd: "No end date",
    from: (date: string) => `from ${date}`,
    until: (date: string) => `until ${date}`,
    slots: (taken: number, max: number) => `${taken} / ${max}`,
    left: (left: number) => `${left} left`,
    funnel: (reserved: number, unlocked: number, expired: number) => `${reserved} / ${unlocked} / ${expired}`,
    rate: (rate: number) => `${rate}% of unlocked`,
    by: (email: string) => `by ${email}`,
    state: { active: "Active", scheduled: "Not started", expired: "Expired", full: "Full", off: "Off" } satisfies Record<GiftState, string>,
    copy: "Copy link",
    copied: "Copied",
    deactivate: "Turn off",
    confirmDeactivate: (code: string) => `Turn off ${code}? New members can no longer enter it; held slots can still unlock.`,
    dialogTitle: "New Pro gift code",
    dialogBody: "Each member can use a code once. Pro is added after any current Pro period.",
    code: "Code (4–20 capital letters or digits)",
    daysField: "Days of Pro",
    max: "Slots",
    unlockField: "Unlock after how many questions or exercises (0 = instant)",
    validFrom: "Starts (optional)",
    validUntil: "Ends (optional, end of day)",
    newOnlyField: "Only members who never had Pro",
    campaign: "Campaign (e.g. Threads 13/12)",
    note: "Internal note (optional)",
    errors: { code: "Codes are 4–20 capital letters or digits.", days: "Days must be 1 to 366.", max: "Slots must be 1 to 100,000.", unlock: "Questions must be 0 to 200.", window: "The end date must be after the start date." } satisfies Record<GiftDraftError, string>,
  },
};

const COLUMNS = 8;

const STATE_TONE: Record<GiftState, string> = { active: "text-success", scheduled: "text-foreground", expired: "text-muted-foreground", full: "text-warning", off: "text-muted-foreground" };

const NO_DEFAULTS: Record<string, string> = {};

// Cài đặt › Gói và mã: bảng Mã tặng Pro (08/12/2026), dưới Mã giảm giá. Phân trang ở server như bảng Người dùng
// (TablePagination), nhưng trang và cỡ trang giữ trong state: ?page=&size= của trang này đã thuộc bảng Mã giảm giá.
export function GiftCodesSection({ locale }: { locale: Locale }) {
  const text = strings[locale];
  const [paging, setPaging] = useState<Paging>({ size: DEFAULT_PAGE_SIZE, page: 1 });
  const setParams = useCallback((patch: ParamPatch) => {
    if (typeof patch.page === "number") setPaging((value) => ({ ...value, page: patch.page as number }));
  }, []);
  const list = usePagedList<Page<AdminGiftCode>>(`/admin/pro/gifts?${new URLSearchParams(pagingQuery(paging))}`, paging, setParams, NO_DEFAULTS);
  const page = list.data;
  const [isCreating, setCreating] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  async function deactivate(gift: AdminGiftCode) {
    if (!window.confirm(text.confirmDeactivate(gift.code))) return;
    try {
      await api(`/admin/pro/gifts/${gift.id}/deactivate`, { method: "POST" });
      setRowError(null);
      list.reload();
    } catch (cause) {
      setRowError(errorMessage(cause));
    }
  }

  async function copy(gift: AdminGiftCode) {
    if (await copyText(giftLink(window.location.origin, gift.code, locale))) {
      setCopiedId(gift.id);
      window.setTimeout(() => setCopiedId((id) => (id === gift.id ? null : id)), 2000);
    }
  }

  return (
    <section aria-labelledby="gift-codes-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="gift-codes-title" className="text-subhead text-foreground">
            {text.title}
          </h2>
          <p className="mt-1 text-ui text-muted-foreground">{text.lead}</p>
        </div>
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
              <TableHead>{text.columns.gift}</TableHead>
              <TableHead>{text.columns.window}</TableHead>
              <TableHead className="text-right">{text.columns.slots}</TableHead>
              <TableHead className="text-right">{text.columns.funnel}</TableHead>
              <TableHead className="text-right">{text.columns.paid}</TableHead>
              <TableHead>{text.columns.status}</TableHead>
              <TableHead className="pr-5" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && page && "opacity-60")}>
            {!page && !list.error && <SkeletonRows columns={COLUMNS} rows={3} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={text.empty} />}
            {page?.items.map((gift) => {
              const state = giftState(gift);
              const rate = paidRate(gift);
              return (
                <TableRow key={gift.id}>
                  <TableCell className="pl-5">
                    <span className="block font-mono text-ui font-semibold tracking-wide">{gift.code}</span>
                    {gift.campaign && <span className="block text-meta text-foreground">{gift.campaign}</span>}
                    <span className="block text-meta text-muted-foreground">
                      {formatDate(locale, gift.createdAt)}
                      {gift.createdBy && `, ${text.by(gift.createdBy.email)}`}
                    </span>
                  </TableCell>
                  <TableCell className="text-meta whitespace-normal">
                    <span className="block text-ui font-semibold">{gift.tier === "MAX" ? text.maxDays(gift.days) : text.days(gift.days)}</span>
                    <span className="block">{text.unlock(gift.unlockAfterCards)}</span>
                    {gift.newMembersOnly && <span className="block text-muted-foreground">{text.newOnly}</span>}
                  </TableCell>
                  <TableCell className="text-meta whitespace-normal tabular-nums">
                    {gift.validFrom && <span className="block">{text.from(formatDate(locale, gift.validFrom))}</span>}
                    <span className={cn("block", !gift.validUntil && "text-muted-foreground")}>{gift.validUntil ? text.until(formatDate(locale, gift.validUntil)) : text.noEnd}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="block text-ui">{text.slots(gift.slotsTaken, gift.maxRedemptions)}</span>
                    <span className="block text-meta text-muted-foreground">{text.left(gift.slotsLeft)}</span>
                  </TableCell>
                  <TableCell className="text-right text-ui tabular-nums">{text.funnel(gift.reserved, gift.unlocked, gift.expired)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className="block text-ui">{gift.paidAfter}</span>
                    {rate !== null && <span className="block text-meta text-muted-foreground">{text.rate(rate)}</span>}
                  </TableCell>
                  <TableCell className={cn("text-meta font-medium", STATE_TONE[state])}>{text.state[state]}</TableCell>
                  <TableCell className="pr-5 text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" onClick={() => void copy(gift)}>
                      {copiedId === gift.id ? text.copied : text.copy}
                    </Button>
                    {gift.active && (
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void deactivate(gift)}>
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
      {page && page.total > 0 && <TablePagination locale={locale} page={paging.page} size={paging.size} shown={page.items.length} total={page.total} onPage={(next) => setPaging((value) => ({ ...value, page: next }))} onSize={(size) => setPaging({ size, page: 1 })} />}
      {isCreating && <CreateGiftDialog locale={locale} onClose={() => setCreating(false)} onCreated={list.reload} />}
    </section>
  );
}

function CreateGiftDialog({ locale, onClose, onCreated }: { locale: Locale; onClose: () => void; onCreated: () => void }) {
  const text = strings[locale];
  const [draft, setDraft] = useState<GiftDraft>(EMPTY_GIFT);
  const set = (patch: Partial<GiftDraft>) => setDraft((value) => ({ ...value, ...patch }));
  const numberClass = "h-11 tabular-nums md:h-10";

  return (
    <FormDialog
      locale={locale}
      title={text.dialogTitle}
      description={text.dialogBody}
      submitLabel={text.create}
      onClose={onClose}
      onSubmit={async () => {
        const result = giftBody(draft);
        if ("error" in result) throw new Error(text.errors[result.error]);
        await api("/admin/pro/gifts", { method: "POST", body: result.body });
        onCreated();
      }}
    >
      <Field id="gift-code" label={text.code}>
        <Input id="gift-code" required maxLength={20} value={draft.code} onChange={(event) => set({ code: event.target.value.toUpperCase() })} className="h-11 font-mono tracking-wide uppercase md:h-10" />
      </Field>
      <Field id="gift-campaign" label={text.campaign}>
        <Input id="gift-campaign" maxLength={80} value={draft.campaign} onChange={(event) => set({ campaign: event.target.value })} className="h-11 md:h-10" />
      </Field>
      <Field id="gift-tier" label={text.tierField}>
        <select id="gift-tier" value={draft.tier ?? "PRO"} onChange={(event) => set({ tier: event.target.value as "PRO" | "MAX" })} className="h-11 w-full border border-input bg-background px-3 text-ui md:h-10">
          <option value="PRO">{text.tierPro}</option>
          <option value="MAX">{text.tierMax}</option>
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="gift-days" label={text.daysField}>
          <Input id="gift-days" type="number" inputMode="numeric" required min={1} max={366} value={draft.days} onChange={(event) => set({ days: event.target.value })} className={numberClass} />
        </Field>
        <Field id="gift-max" label={text.max}>
          <Input id="gift-max" type="number" inputMode="numeric" required min={1} value={draft.maxRedemptions} onChange={(event) => set({ maxRedemptions: event.target.value })} className={numberClass} />
        </Field>
        <Field id="gift-unlock" label={text.unlockField}>
          <Input id="gift-unlock" type="number" inputMode="numeric" required min={0} max={200} value={draft.unlockAfterCards} onChange={(event) => set({ unlockAfterCards: event.target.value })} className={numberClass} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField locale={locale} id="gift-start" label={text.validFrom} value={draft.validFrom} onChange={(validFrom) => set({ validFrom })} />
        <DateField locale={locale} id="gift-end" label={text.validUntil} value={draft.validUntil} onChange={(validUntil) => set({ validUntil })} />
      </div>
      <label className="flex items-center gap-2 text-ui text-foreground">
        <Checkbox checked={draft.newMembersOnly} onCheckedChange={(value) => set({ newMembersOnly: value === true })} />
        {text.newOnlyField}
      </label>
      <Field id="gift-note" label={text.note}>
        <Input id="gift-note" maxLength={300} value={draft.note} onChange={(event) => set({ note: event.target.value })} className="h-11 md:h-10" />
      </Field>
    </FormDialog>
  );
}
