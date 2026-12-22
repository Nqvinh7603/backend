"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, type BankTransfer, type BankTransferPage, type InboxPage, type PaymentOrder } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { amountGap, transferReason } from "./order-status";
import { FormDialog } from "./pro-dialogs";
import { formatVnd } from "./pro-format";
import { useResource } from "./use-resource";

const TEXT = {
  vi: {
    title: "Giao dịch chưa khớp",
    lead: "Tiền đã về tài khoản nhưng không tự khớp được đơn nào. Ghép vào đúng đơn (mở Pro) hoặc ghi chú cách đã xử lý (hoàn tiền…).",
    columns: { at: "Nhận lúc", amount: "Số tiền", memo: "Nội dung chuyển khoản", reason: "Lý do" },
    noMemo: "(không có nội dung)",
    code: (code: string) => `Mã trong nội dung: ${code}`,
    match: "Ghép vào đơn",
    dismiss: "Đã xử lý",
    matchTitle: "Ghép giao dịch vào đơn",
    matchBody: "Đơn được xác nhận bằng giao dịch này và người mua có Pro ngay. Không hoàn tác được.",
    orderCode: "Mã đơn",
    orderHint: "Mã 7 ký tự, bắt đầu bằng SR.",
    orderNotFound: "Không có đơn nào mã này.",
    orderPaid: "Đơn này đã thanh toán rồi.",
    order: (amount: string, status: string, who: string) => `Đơn ${amount} · ${status} · ${who}`,
    gap: (paid: string, due: string, diff: string, isShort: boolean) => `Giao dịch ${paid}, đơn cần ${due}: ${isShort ? "thiếu" : "thừa"} ${diff}. Chỉ ghép khi đã thống nhất với người mua (bù tiền hoặc hoàn phần thừa).`,
    dismissTitle: "Đánh dấu đã xử lý",
    dismissBody: "Giao dịch rời hàng chờ, ghi chú lưu vào nhật ký. Không mở Pro cho ai.",
    note: "Ghi chú",
    notePlaceholder: "Ví dụ: đã hoàn tiền qua MB ngày 09/12",
    loadFailed: "Chưa tải được giao dịch chưa khớp.",
  },
  en: {
    title: "Unmatched transfers",
    lead: "Money reached the account but matched no order on its own. Match it to the right order (opens Pro) or note how it was handled (refund…).",
    columns: { at: "Received", amount: "Amount", memo: "Transfer note", reason: "Reason" },
    noMemo: "(no note)",
    code: (code: string) => `Code in note: ${code}`,
    match: "Match to order",
    dismiss: "Handled",
    matchTitle: "Match transfer to an order",
    matchBody: "The order is confirmed with this transfer and the buyer gets Pro at once. This cannot be undone.",
    orderCode: "Order code",
    orderHint: "7 characters, starting with SR.",
    orderNotFound: "No order with this code.",
    orderPaid: "This order is already paid.",
    order: (amount: string, status: string, who: string) => `Order ${amount} · ${status} · ${who}`,
    gap: (paid: string, due: string, diff: string, isShort: boolean) => `Transfer ${paid}, order needs ${due}: ${isShort ? "short by" : "over by"} ${diff}. Match only after agreeing with the buyer (top-up or partial refund).`,
    dismissTitle: "Mark as handled",
    dismissBody: "The transfer leaves the queue; the note goes to the audit log. Nobody gets Pro.",
    note: "Note",
    notePlaceholder: "e.g. refunded via MB on 09/12",
    loadFailed: "Could not load unmatched transfers.",
  },
} satisfies Record<Locale, unknown>;

type Dialog = { kind: "match" | "dismiss"; transfer: BankTransfer };

// Hàng chờ "Giao dịch chưa khớp" (09/12/2026, GET /api/admin/pro/transfers): nằm trên bảng Đơn hàng ở tab Cần xử lý.
// Không có giao dịch nào thì không hiện gì. Ghép mở hộp xác nhận (cảnh báo khi số tiền lệch đơn); Đã xử lý bắt ghi chú.
export function UnmatchedTransfers({ locale, onChanged }: { locale: Locale; onChanged: () => void }) {
  const t = TEXT[locale];
  const list = useResource<BankTransferPage>("/admin/pro/transfers?status=OPEN&size=100");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const time = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  if (list.error) return <p className="text-ui text-destructive">{t.loadFailed}</p>;
  const items = list.data?.items ?? [];
  if (items.length === 0) return null;
  const done = () => {
    setDialog(null);
    list.reload();
    onChanged();
  };

  return (
    <section aria-labelledby="unmatched-title" className="border border-warning/50 bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 id="unmatched-title" className="flex items-center gap-2 text-item text-foreground">
          <TriangleAlert className="size-4 text-warning" aria-hidden />
          {t.title}
          <span className="text-meta font-medium text-muted-foreground tabular-nums">{list.data?.total ?? items.length}</span>
        </h2>
        <p className="mt-0.5 text-meta text-muted-foreground">{t.lead}</p>
      </div>
      <ul className="divide-y divide-border">
        {items.map((transfer) => (
          <li key={transfer.id} data-transfer-row className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="w-28 shrink-0">
              <p className="text-ui font-semibold text-foreground tabular-nums">{formatVnd(transfer.amountVnd)}</p>
              <p className="text-meta text-muted-foreground tabular-nums">{time.format(new Date(transfer.receivedAt))}</p>
            </div>
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-mono text-meta text-foreground" title={transfer.memo ?? undefined}>{transfer.memo || t.noMemo}</p>
              <p className="text-meta text-muted-foreground">
                {transferReason(transfer.reason, locale, transfer.note)}
                {transfer.orderCode && <> · {t.code(transfer.orderCode)}</>}
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setDialog({ kind: "match", transfer })}>
                {t.match}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "dismiss", transfer })}>
                {t.dismiss}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {dialog?.kind === "match" && <MatchDialog locale={locale} transfer={dialog.transfer} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === "dismiss" && <DismissDialog locale={locale} transfer={dialog.transfer} onClose={() => setDialog(null)} onDone={done} />}
    </section>
  );
}

const STATUS = { vi: { PENDING: "chờ chuyển", PAID_CLAIMED: "báo đã chuyển", CONFIRMED: "đã trả", EXPIRED: "hết hạn", CANCELLED: "đã huỷ/thay" }, en: { PENDING: "awaiting", PAID_CLAIMED: "marked paid", CONFIRMED: "paid", EXPIRED: "expired", CANCELLED: "cancelled/replaced" } } as const;

function MatchDialog({ locale, transfer, onClose, onDone }: { locale: Locale; transfer: BankTransfer; onClose: () => void; onDone: () => void }) {
  const t = TEXT[locale];
  const [code, setCode] = useState(transfer.orderCode ?? "");
  const [found, setFound] = useState<{ code: string; order: PaymentOrder | null } | null>(null);
  const normalized = code.replace(/\s+/g, "").toUpperCase();
  const isWellFormed = /^SR[A-Z0-9]{5}$/.test(normalized);
  useEffect(() => {
    if (!isWellFormed) return;
    let isCancelled = false;
    api<InboxPage>(`/admin/pro/inbox?kind=ORDER&status=ALL&noise=true&size=1&q=${normalized}`).then(
      (page) => !isCancelled && setFound({ code: normalized, order: page.items.find((item) => item.kind === "ORDER" && item.order.code === normalized)?.order ?? null }),
      () => !isCancelled && setFound({ code: normalized, order: null }),
    );
    return () => {
      isCancelled = true;
    };
  }, [normalized, isWellFormed]);
  const order = found?.code === normalized ? found.order : undefined;
  const gap = order ? amountGap(transfer.amountVnd, order.amountVnd) : 0;
  return (
    <FormDialog
      locale={locale}
      title={t.matchTitle}
      description={t.matchBody}
      submitLabel={t.match}
      isSubmitDisabled={!order || order.status === "CONFIRMED"}
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/transfers/${transfer.id}/match`, { method: "POST", body: { orderCode: normalized } });
        onDone();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="match-order-code">{t.orderCode}</Label>
        <Input id="match-order-code" required autoComplete="off" spellCheck={false} maxLength={16} value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} aria-describedby="match-order-hint" className="h-11 font-mono tracking-wide md:h-10" />
        <p id="match-order-hint" className="text-meta text-muted-foreground">
          {!isWellFormed ? t.orderHint : order === null ? t.orderNotFound : order?.status === "CONFIRMED" ? t.orderPaid : order ? t.order(formatVnd(order.amountVnd), STATUS[locale][order.status], order.user.name ?? order.user.email) : "…"}
        </p>
      </div>
      {order && order.status !== "CONFIRMED" && gap !== 0 && (
        <p role="note" className="flex gap-2 border border-warning/40 bg-warning-bg px-4 py-3 text-ui text-foreground">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>{t.gap(formatVnd(transfer.amountVnd), formatVnd(order.amountVnd), formatVnd(Math.abs(gap)), gap < 0)}</span>
        </p>
      )}
    </FormDialog>
  );
}

function DismissDialog({ locale, transfer, onClose, onDone }: { locale: Locale; transfer: BankTransfer; onClose: () => void; onDone: () => void }) {
  const t = TEXT[locale];
  const [note, setNote] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={t.dismissTitle}
      description={t.dismissBody}
      submitLabel={t.dismiss}
      isSubmitDisabled={!note.trim()}
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/transfers/${transfer.id}/dismiss`, { method: "POST", body: { note: note.trim() } });
        onDone();
      }}
    >
      <p className="text-ui text-muted-foreground tabular-nums">
        {formatVnd(transfer.amountVnd)} · <span className="font-mono">{transfer.memo || t.noMemo}</span>
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dismiss-note">{t.note}</Label>
        <Textarea id="dismiss-note" required maxLength={500} rows={3} placeholder={t.notePlaceholder} value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
    </FormDialog>
  );
}
