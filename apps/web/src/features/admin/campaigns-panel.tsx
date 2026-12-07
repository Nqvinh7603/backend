"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { CampaignSheet, CampaignStatusBadge } from "./campaign-sheet";
import { campaignStrings, type CampaignStrings } from "./campaign-strings";
import { EmptyRow, FilterSelect, SkeletonRows, TablePagination } from "./data-table";
import { CAMPAIGN_DEFAULTS, CAMPAIGN_FILTER_STATUSES, CAMPAIGN_FILTER_TYPES, campaignsRequest, progressOf, readCampaignsView, type CampaignPage, type MailCampaign } from "./email-format";
import { LoadError } from "./list-states";
import type { NewsletterPost } from "./newsletter";
import { isRowOpenClick } from "./person-detail-format";
import { has, type Actor } from "./rbac";
import { pageCount } from "./table-state";
import { errorMessage } from "./use-resource";

const COLUMNS = 7;

// Tab Chiến dịch (07/12/2026, chủ dự án: "quản lý chiến dịch"): mọi chiến dịch, mới nhất trước, lọc loại / trạng thái, phân trang
// như bảng Người dùng (?page=&size=). Bấm dòng mở ngăn bên phải (?row=<id>, "new" = tạo mới): nháp và đã hẹn giờ thì sửa,
// xem trước, gửi thử, hẹn giờ, gửi; đã gửi thì kết quả. Quyền newsletter.send mới sửa / gửi; users.read chỉ xem.
export function CampaignsPanel({ locale, actor, posts }: { locale: Locale; actor: Actor; posts: NewsletterPost[] }) {
  const t = campaignStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readCampaignsView(params);
  const request = campaignsRequest(view);
  const [page, setPage] = useState<CampaignPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const latest = useRef(0);
  const isLoading = loadedKey !== `${request}#${version}`;
  const canManage = has(actor, "newsletter.send");

  useEffect(() => {
    const id = ++latest.current;
    const key = `${request}#${version}`;
    api<CampaignPage>(request).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
        setLoadedKey(key);
        if (view.size !== "all" && result.total > 0 && view.page > pageCount(result.total, view.size)) setParams({ page: pageCount(result.total, view.size) }, "replace", CAMPAIGN_DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [request, version, view.size, view.page, setParams]);

  const row = params.get("row");
  const selected: number | "new" | null = row === "new" ? "new" : Number.isInteger(Number(row)) && Number(row) > 0 ? Number(row) : null;
  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null, row: null }, "push", CAMPAIGN_DEFAULTS);
  const hasFilters = view.type !== "all" || view.status !== "all";
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label={t.filters.type} value={view.type} onChange={(type) => setFilter({ type })} options={CAMPAIGN_FILTER_TYPES.map((type) => ({ value: type, label: type === "all" ? t.filters.allTypes : t.types[type] }))} />
        <FilterSelect label={t.filters.status} value={view.status} onChange={(status) => setFilter({ status })} options={CAMPAIGN_FILTER_STATUSES.map((status) => ({ value: status, label: status === "all" ? t.filters.allStatuses : t.statuses[status] }))} />
        {page && <span className="text-meta text-muted-foreground tabular-nums">{t.summary(number.format(page.total))}</span>}
        {canManage && (
          <Button className="ml-auto" onClick={() => setParams({ row: "new" }, "push")}>
            <Plus aria-hidden />
            {t.create}
          </Button>
        )}
      </div>

      {error && <LoadError locale={locale} message={error} onRetry={() => setVersion((value) => value + 1)} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.columns.name}</TableHead>
              <TableHead>{t.columns.type}</TableHead>
              <TableHead>{t.columns.status}</TableHead>
              <TableHead className="text-right">{t.columns.recipients}</TableHead>
              <TableHead>{t.columns.delivery}</TableHead>
              <TableHead>{t.columns.time}</TableHead>
              <TableHead className="pr-4">{t.columns.by}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={COLUMNS} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={hasFilters ? t.empty : t.emptyAll} onClear={hasFilters ? () => setParams({ type: null, status: null, page: null, row: null }, "push", CAMPAIGN_DEFAULTS) : undefined} />}
            {page?.items.map((campaign) => {
              const open = () => setParams({ row: campaign.id }, "push");
              const onClick = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open();
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open();
              };
              const name = campaign.name || campaign.title || t.types[campaign.type];
              return (
                <TableRow
                  key={campaign.id}
                  data-campaign-row
                  tabIndex={0}
                  aria-label={t.rowLabel(name)}
                  aria-selected={campaign.id === selected}
                  className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", campaign.id === selected && "bg-primary-light hover:bg-primary-light")}
                  onClick={onClick}
                  onKeyDown={onKey}
                >
                  <TableCell className="max-w-80 py-3 pl-4">
                    <p className="truncate text-ui font-medium text-foreground" title={name}>{name}</p>
                    {campaign.title && campaign.title !== name && <p className="truncate text-meta text-muted-foreground" title={campaign.title}>{campaign.title}</p>}
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap text-nav-foreground">{t.types[campaign.type]}</TableCell>
                  <TableCell>
                    <CampaignStatusBadge status={campaign.status} label={t.statuses[campaign.status]} />
                  </TableCell>
                  <TableCell className="text-right text-ui text-foreground tabular-nums">{campaign.status === "DRAFT" || campaign.status === "SCHEDULED" ? "—" : number.format(campaign.recipients)}</TableCell>
                  <TableCell className="min-w-36">
                    <Delivery t={t} campaign={campaign} number={number} />
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{when(t, campaign, time)}</TableCell>
                  <TableCell className="max-w-48 truncate pr-4 text-ui text-muted-foreground" title={campaign.createdByEmail ?? undefined}>{campaign.createdByEmail ?? "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {page && page.total > 0 && <TablePagination locale={locale} page={view.page} size={view.size} shown={page.items.length} total={page.total} onPage={(next) => setParams({ page: next, row: null }, "push", CAMPAIGN_DEFAULTS)} onSize={(next) => setParams({ size: next, page: null, row: null }, "push", CAMPAIGN_DEFAULTS)} />}

      <CampaignSheet
        locale={locale}
        canManage={canManage}
        selected={selected}
        posts={posts}
        onChanged={() => setVersion((value) => value + 1)}
        onOpen={(id) => setParams({ row: id }, "replace")}
        onClose={() => setParams({ row: null }, "replace")}
      />
    </div>
  );
}

function when(t: CampaignStrings, campaign: MailCampaign, time: Intl.DateTimeFormat) {
  if (campaign.status === "SCHEDULED" && campaign.scheduledAt) return t.scheduledFor(time.format(new Date(campaign.scheduledAt)));
  if (campaign.startedAt) return t.sentAt(time.format(new Date(campaign.startedAt)));
  return t.createdAt(time.format(new Date(campaign.createdAt)));
}

// Đang gửi: thanh tiến độ mảnh + "đã xong / tổng"; đã gửi: số gửi được, lỗi đỏ khi có.
function Delivery({ t, campaign, number }: { t: CampaignStrings; campaign: MailCampaign; number: Intl.NumberFormat }) {
  if (campaign.status === "DRAFT" || campaign.status === "SCHEDULED") return <span className="text-ui text-muted-foreground">—</span>;
  const progress = progressOf(campaign);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-ui text-foreground tabular-nums">
        {campaign.status === "SENDING" ? t.progress(number.format(campaign.sent + campaign.failed), number.format(campaign.recipients)) : number.format(campaign.sent)}
        {campaign.failed > 0 && <span className="text-destructive"> / {number.format(campaign.failed)}</span>}
      </p>
      {campaign.status === "SENDING" && (
        <span className="block h-1 w-full bg-muted" aria-hidden>
          <span className="block h-full bg-primary" style={{ width: `${progress}%` }} />
        </span>
      )}
    </div>
  );
}
