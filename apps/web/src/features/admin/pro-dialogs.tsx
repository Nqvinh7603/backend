"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api, type Page, type ProUser, type QuestionView } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import type { ParamPatch } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { TablePagination } from "./data-table";
import { formatDate, questionLink, todayParam } from "./pro-format";
import { proStrings } from "./pro-strings";
import { DEFAULT_PAGE_SIZE, pagingQuery, type PageSize } from "./table-state";
import { usePagedList } from "./use-paged-list";
import { errorMessage } from "./use-resource";

const NO_DEFAULTS = {};

// Hộp thoại có form của tab Pro: tiêu đề, một câu giải thích, các ô, nút gửi. Lỗi server hiện nguyên văn trong hộp.
// isSubmitDisabled: khoá nút gửi (và Enter) tới khi form đủ điều kiện, ví dụ mã giao dịch ngân hàng khi xác nhận đơn.
export function FormDialog({ locale, title, description, submitLabel, isDestructive, isSubmitDisabled = false, onSubmit, onClose, children }: { locale: Locale; title: string; description: string; submitLabel: string; isDestructive?: boolean; isSubmitDisabled?: boolean; onSubmit: () => Promise<void>; onClose: () => void; children: ReactNode }) {
  const text = proStrings(locale);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (isBusy || isSubmitDisabled) return;
    setBusy(true);
    try {
      await onSubmit();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-md" onInteractOutside={(event) => event.preventDefault()}>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="px-6 pt-6 pr-12">
            <DialogTitle className="text-subhead text-foreground">{title}</DialogTitle>
            <DialogDescription className="mt-2 text-desc text-pretty">{description}</DialogDescription>
          </div>
          <div className="scrollbar-clean flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {children}
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-ui text-destructive">
                {error}
              </p>
            )}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button type="button" variant="secondary" className="h-11 md:h-10">
                {text.cancelButton}
              </Button>
            </DialogClose>
            <Button type="submit" variant={isDestructive ? "destructive" : "default"} className="h-11 md:h-10" aria-busy={isBusy} disabled={isBusy || isSubmitDisabled}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Ô nhập dùng chung trong hộp thoại: nhãn + input / textarea / date.
export function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

// Không chọn được ngày đã qua (như min={todayParam()} của ô date cũ).
export function DateField({ id, label, value, onChange, locale }: { id: string; label: string; value: string; onChange: (value: string) => void; locale: Locale }) {
  return (
    <Field id={id} label={label}>
      <DatePicker id={id} locale={locale} min={todayParam()} value={value} onChange={onChange} />
    </Field>
  );
}

export function TextField({ id, label, value, onChange, isRequired, isMultiline, maxLength = 500 }: { id: string; label: string; value: string; onChange: (value: string) => void; isRequired?: boolean; isMultiline?: boolean; maxLength?: number }) {
  return (
    <Field id={id} label={label}>
      {isMultiline ? (
        <Textarea id={id} required={isRequired} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} className="min-h-20" />
      ) : (
        <Input id={id} required={isRequired} maxLength={maxLength} value={value} onChange={(event) => onChange(event.target.value)} className="h-11 md:h-10" />
      )}
    </Field>
  );
}

// Lịch sử xem câu Pro của một người (GET /admin/pro/users/{id}/views), phân trang như bảng Người dùng. Trang và cỡ trang
// giữ trong hộp thoại, không vào URL: hộp mở đè lên bảng khác (Người dùng, Cảnh báo) vốn đã dùng ?page=&size=.
export function ViewHistoryDialog({ locale, user, onClose }: { locale: Locale; user: ProUser; onClose: () => void }) {
  const text = proStrings(locale);
  const [paging, setPaging] = useState<{ size: PageSize; page: number }>({ size: DEFAULT_PAGE_SIZE, page: 1 });
  // Kẹp trang (usePagedList) đổi trang trong state của hộp thoại thay vì URL; hàm ổn định để effect không chạy lại.
  const setLocalPage = useCallback((patch: ParamPatch) => {
    const page = patch.page;
    if (typeof page === "number") setPaging((value) => ({ ...value, page }));
  }, [setPaging]);
  const list = usePagedList<Page<QuestionView> & { user: ProUser }>(`/admin/pro/users/${user.id}/views?${new URLSearchParams(pagingQuery(paging))}`, paging, setLocalPage, NO_DEFAULTS);
  const items = list.data?.items;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-3xl">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-subhead text-foreground">{text.viewsTitle(user.email)}</DialogTitle>
          <DialogDescription className="mt-2 text-desc text-pretty">{text.viewsBody}</DialogDescription>
        </div>
        <div className="scrollbar-clean flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 py-5">
          {list.error && <p className="text-ui text-destructive">{list.error}</p>}
          {!items && !list.error && <p className="text-ui text-muted-foreground">{text.loading}</p>}
          {items?.length === 0 && <p className="py-6 text-center text-ui text-muted-foreground">{text.emptyViews}</p>}
          {items && items.length > 0 && (
            <div className="overflow-x-auto border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">{text.question}</TableHead>
                    <TableHead>{text.day}</TableHead>
                    <TableHead>{text.first}</TableHead>
                    <TableHead className="text-right">{text.hits}</TableHead>
                    <TableHead>{text.country}</TableHead>
                    <TableHead>{text.ip}</TableHead>
                    <TableHead className="pr-4">{text.session}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && "opacity-60")}>
                  {items.map((view, index) => (
                    <TableRow key={`${view.day}-${view.question}-${view.sessionHash ?? index}`}>
                      <TableCell className="max-w-64 pl-4 text-ui">
                        <a href={questionLink(locale, view.question)} target="_blank" rel="noreferrer" className="block truncate font-medium text-primary hover:underline">
                          {view.question}
                        </a>
                                              </TableCell>
                      <TableCell className="text-meta tabular-nums">{formatDate(locale, view.day)}</TableCell>
                      <TableCell className="text-meta text-muted-foreground tabular-nums">{formatDate(locale, view.firstAt, true)}</TableCell>
                      <TableCell className="text-right text-meta tabular-nums">{view.hits}</TableCell>
                      <TableCell className="text-meta">{view.country ?? "—"}</TableCell>
                      <TableCell className="font-mono text-meta text-muted-foreground">{view.ipHash ?? "—"}</TableCell>
                      <TableCell className="pr-4 font-mono text-meta text-muted-foreground">{view.sessionHash ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {list.data && list.data.total > 0 && <TablePagination locale={locale} page={paging.page} size={paging.size} shown={list.data.items.length} total={list.data.total} onPage={(page) => setPaging((value) => ({ ...value, page }))} onSize={(size) => setPaging({ size, page: 1 })} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Thu hồi Pro (POST /admin/pro/users/{id}/revoke), dùng ở tab Pro và Cảnh báo.
export function RevokeDialog({ locale, user, onClose, onDone }: { locale: Locale; user: ProUser; onClose: () => void; onDone: () => void }) {
  const text = proStrings(locale);
  const [reason, setReason] = useState("");
  return (
    <FormDialog
      locale={locale}
      title={text.revokeTitle(user.email)}
      description={text.revokeBody}
      submitLabel={text.revoke}
      isDestructive
      onClose={onClose}
      onSubmit={async () => {
        await api(`/admin/pro/users/${user.id}/revoke`, { method: "POST", body: { reason: reason.trim() || undefined } });
        onDone();
      }}
    >
      <TextField id="revoke-reason" label={text.reasonOptional} value={reason} onChange={setReason} isMultiline />
    </FormDialog>
  );
}
