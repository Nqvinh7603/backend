"use client";

import { Check, History, UserMinus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, type ProAlert, type ProUser } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { RevokeDialog, ViewHistoryDialog } from "./pro-dialogs";
import { detailEntries, formatDate, withQuery } from "./pro-format";
import { FilterSelect } from "./data-table";
import { ListState, UserCell } from "./pro-panel";
import { useStatusParam } from "./use-status-param";
import { proStrings } from "./pro-strings";
import { canManagePro, type Actor } from "./rbac";
import { useCursorList } from "./use-cursor-list";
import { errorMessage } from "./use-resource";

type Filter = "OPEN" | "ALL";
const FILTERS: Filter[] = ["ALL", "OPEN"];

// Cài đặt › Cảnh báo hệ thống (quyền members.approve): chạm giới hạn ngày, nhiều quốc gia / phiên trong ngày (dùng chung
// tài khoản), xem dồn dập. Mặc định Tất cả, cảnh báo chưa xem ghim đầu (API sắp sẵn), nền hổ phách; ?status=OPEN chỉ còn
// cảnh báo chưa xem. Mỗi dòng: Đã xem, Lịch sử xem, Thu hồi Pro. Cùng nội dung có trong email tổng hợp gửi quản trị.
export function AlertsPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const text = proStrings(locale);
  const [filter, setFilter] = useStatusParam(FILTERS, "ALL");
  const list = useCursorList<ProAlert>((cursor) => withQuery("/admin/pro/alerts", { status: filter, cursor }));
  const [dialog, setDialog] = useState<{ kind: "views" | "revoke"; user: ProUser } | null>(null);

  async function ack(alert: ProAlert) {
    try {
      await api(`/admin/pro/alerts/${alert.id}/ack`, { method: "POST" });
      const now = new Date().toISOString();
      list.setItems((items) => (filter === "OPEN" ? (items?.filter((item) => item.id !== alert.id) ?? null) : (items?.map((item) => (item.id === alert.id ? { ...item, acknowledgedAt: now } : item)) ?? null)));
    } catch (cause) {
      list.setError(errorMessage(cause));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label={text.status} value={filter} onChange={(value) => setFilter(value as Filter)} options={FILTERS.map((item) => ({ value: item, label: text.alertFilter[item] }))} />
      </div>
      <ListState locale={locale} onRetry={list.reload} error={list.error} isLoading={!list.items} isEmpty={list.items?.length === 0} empty={text.emptyAlerts} loading={text.loading} />
      {list.items && list.items.length > 0 && (
        <ul className="divide-y divide-border border border-border bg-card">
          {list.items.map((alert) => {
            const lines = detailEntries(alert.detail);
            const allowed = canManagePro(actor, alert.user);
            return (
              <li key={alert.id} className={cn("grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8", !alert.acknowledgedAt && "bg-warning-bg/40")}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className={cn("text-ui font-semibold", alert.acknowledgedAt ? "text-muted-foreground" : alert.kind === "LIMIT_HIT" ? "text-warning" : "text-destructive")}>{text.alertKind[alert.kind]}</span>
                    <span className="text-meta text-muted-foreground tabular-nums">
                      {formatDate(locale, alert.createdAt, true)}
                    </span>
                    {alert.acknowledgedAt && <span className="text-meta text-muted-foreground">{text.acked(formatDate(locale, alert.acknowledgedAt, true))}</span>}
                  </p>
                  <div className="mt-1">
                    <UserCell user={alert.user} />
                  </div>
                  {lines.length > 0 && (
                    <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-meta">
                      {lines.map(([key, value], index) => (
                        <div key={`${key}-${index}`} className="flex gap-1.5">
                          {key && <dt className="text-muted-foreground">{key}:</dt>}
                          <dd className="font-medium text-foreground tabular-nums">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-2 lg:justify-end">
                  {!alert.acknowledgedAt && (
                    <Button size="sm" variant="outline" onClick={() => ack(alert)}>
                      <Check />
                      {text.ack}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "views", user: alert.user })}>
                    <History />
                    {text.views}
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" disabled={!allowed} title={allowed ? undefined : text.noRight} onClick={() => setDialog({ kind: "revoke", user: alert.user })}>
                    <UserMinus />
                    {text.revoke}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.cursor && (
        <Button variant="outline" className="self-start" disabled={list.isLoading} onClick={list.more}>
          {text.more}
        </Button>
      )}
      {dialog?.kind === "views" && <ViewHistoryDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === "revoke" && <RevokeDialog locale={locale} user={dialog.user} onClose={() => setDialog(null)} onDone={list.reload} />}
    </div>
  );
}
