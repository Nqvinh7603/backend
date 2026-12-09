"use client";

import { Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { Audience } from "@/features/access/audience";
import { api } from "@/features/api/client";
import { useMenu } from "@/features/shell/menu-provider";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isLaunch, isLaunched, type AdminFlag } from "./access-admin";
import { accessStrings, flagText } from "./access-strings";
import { EmptyRow, SkeletonRows, TablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { Field, FormDialog } from "./pro-dialogs";
import { formatDate } from "./pro-format";
import { DEFAULT_PAGE_SIZE, type PageSize } from "./table-state";
import { errorMessage, useResource } from "./use-resource";

const COLUMNS = 4;

type Pending = { flag: AdminFlag; audience: Audience };

// Phân quyền › Tính năng: mỗi tính năng chưa ra mắt một dòng, ô chọn "Ai thấy". Thu hẹp hay mở dần (chủ site → quản trị
// → Pro …) lưu ngay; mở tới nhóm ra mắt hay Mọi người thì hỏi xác nhận "Ra mắt" trước. Cờ đang bị biến môi trường ghim
// thì khoá ô chọn và nói vì sao. API kiểm quyền features.manage và lưu nhật ký.
export function FeaturesPanel({ locale }: { locale: Locale }) {
  const text = accessStrings(locale);
  const flags = useResource<AdminFlag[]>("/admin/features");
  const menu = useMenu();
  const [pending, setPending] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const rows = flags.data ?? [];
  const shown = size === "all" ? rows : rows.slice((page - 1) * size, page * size);

  async function save(flag: AdminFlag, audience: Audience, withNote?: string) {
    setBusyKey(flag.key);
    try {
      await api(`/admin/features/${flag.key}`, { method: "PUT", body: { audience, note: withNote } });
      toast.success(text.saved);
      flags.reload();
      // Mục menu có thể đi theo cờ (Kiểm tra trình độ): sidebar hỏi lại ngay.
      menu.reload();
    } finally {
      setBusyKey(null);
    }
  }

  function choose(flag: AdminFlag, audience: Audience) {
    if (audience === flag.audience) return;
    if (isLaunch(flag, audience)) {
      setNote("");
      setPending({ flag, audience });
      return;
    }
    save(flag, audience).catch((cause: unknown) => toast.error(errorMessage(cause)));
  }

  const pendingText = pending ? flagText(text, pending.flag.key) : null;

  return (
    <>
      {flags.error && <LoadError locale={locale} message={flags.error} onRetry={flags.reload} />}
      <div className="border border-border bg-card">
        <Table>
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">{text.columns.feature}</TableHead>
              <TableHead className="hidden md:table-cell">{text.columns.status}</TableHead>
              <TableHead>{text.columns.audience}</TableHead>
              <TableHead className="hidden pr-5 lg:table-cell">{text.columns.updated}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={flags.isLoading} className={cn("transition-opacity", flags.isLoading && flags.data && "opacity-60")}>
            {!flags.data && !flags.error && <SkeletonRows columns={COLUMNS} rows={3} />}
            {flags.data?.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={text.empty} />}
            {shown.map((flag) => {
              const about = flagText(text, flag.key);
              const launched = isLaunched(flag);
              return (
                <TableRow key={flag.key} data-flag={flag.key} className="hover:bg-transparent">
                  <TableCell className="max-w-[28rem] py-3 pl-5 align-top whitespace-normal">
                    <p className="text-ui font-semibold text-foreground">{about.name}</p>
                    <p className="text-meta text-muted-foreground">{flag.key}</p>
                    {about.description && <p className="mt-1 text-desc text-muted-foreground">{about.description}</p>}
                    {flag.note && <p className="mt-1 text-desc text-foreground">{flag.note}</p>}
                  </TableCell>
                  <TableCell className="hidden py-3 align-top md:table-cell">
                    <span className={cn("text-ui font-medium", launched ? "text-success" : "text-muted-foreground")}>{launched ? text.launched : text.notLaunched}</span>
                  </TableCell>
                  <TableCell className="py-3 align-top whitespace-normal">
                    <Select value={flag.audience} disabled={Boolean(flag.pinnedBy) || busyKey === flag.key} onValueChange={(value) => choose(flag, value as Audience)}>
                      <SelectTrigger aria-label={`${text.columns.audience}: ${about.name}`} className="h-9 w-56 max-w-full bg-card">
                        <SelectValue>{text.audiences[flag.audience]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent align="start">
                        {flag.audiences.map((audience) => (
                          <SelectItem key={audience} value={audience}>
                            {text.audiences[audience]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {flag.pinnedBy && (
                      <p className="mt-2 flex max-w-64 items-start gap-1.5 text-meta text-warning">
                        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        {text.pinned(flag.pinnedBy)}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="hidden py-3 pr-5 align-top text-meta text-muted-foreground lg:table-cell">
                    <p className="tabular-nums">{formatDate(locale, flag.updatedAt, true)}</p>
                    {flag.updatedBy && <p>{text.updatedBy(flag.updatedBy)}</p>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {rows.length > 0 && <TablePagination locale={locale} page={page} size={size} shown={shown.length} total={rows.length} onPage={setPage} onSize={(next) => {
            setSize(next);
            setPage(1);
          }} />}

      {pending && pendingText && (
        <FormDialog
          locale={locale}
          title={text.launchTitle(pendingText.name)}
          description={[text.launchBody(pendingText.name, text.audiences[pending.audience]), pendingText.launchNote].filter(Boolean).join(" ")}
          submitLabel={text.launchButton}
          onSubmit={() => save(pending.flag, pending.audience, note.trim() || undefined)}
          onClose={() => setPending(null)}
        >
          <Field id="launch-note" label={text.note}>
            <Textarea id="launch-note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} className="min-h-20" />
          </Field>
        </FormDialog>
      )}
    </>
  );
}
