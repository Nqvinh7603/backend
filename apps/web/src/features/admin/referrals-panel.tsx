"use client";

import { type KeyboardEvent, type MouseEvent } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Page } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterSelect, SkeletonRows, ToolbarSearch, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { isRowOpenClick } from "./person-detail-format";
import type { Actor } from "./rbac";
import { ReferralDetailSheet, ReferralStatusBadge } from "./referral-detail-sheet";
import { evidenceMet, isStale, nameOf, readReferralsView, reasonKey, REFERRAL_FILTERS, REFERRALS_DEFAULTS, referralsPath, type AdminReferral, type ReferralParty } from "./referrals-format";
import { referralStrings } from "./referrals-strings";
import { usePagedList } from "./use-paged-list";

const COLUMNS = 6;

// Bảng Giới thiệu (07/12/2026): mọi lời mời bạn bè (GET /api/admin/referrals/list, quyền users.read), mới nhất trước, mặc định
// "Cần xem" (bị chặn, hoặc chờ quá 3 ngày). Lọc ?status=, tìm ?q= (tên / email của cả hai bên), dòng đang xem ?row=<id>,
// trang ?page=&size= (như bảng Người dùng), tất cả trong URL. Bấm dòng (Enter / Space khi dòng có focus) mở ngăn chi tiết có nút Duyệt thưởng / Chặn.
export function ReferralsPanel({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = referralStrings(locale);
  const [params, setParams] = useUrlParams();
  const view = readReferralsView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q, row: null, page: null }, mode));
  const list = usePagedList<Page<AdminReferral>>(referralsPath(view), view.paging, setParams, REFERRALS_DEFAULTS);
  const rowParam = Number(params.get("row"));
  const selectedId = Number.isInteger(rowParam) && rowParam > 0 ? rowParam : null;
  const setFilter = (change: Record<string, string>) => setParams({ ...change, row: null, page: null }, "push", REFERRALS_DEFAULTS);
  const open = (referral: AdminReferral) => setParams({ row: referral.id }, "push");
  const hasFilters = view.status !== "review" || Boolean(view.query.trim());
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const page = list.data;
  const items = page?.items;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-referrals-search" className="sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.statusLabel} value={view.status} onChange={(status) => setFilter({ status })} options={REFERRAL_FILTERS.map((status) => ({ value: status, label: t.filters[status] }))} />
        {page && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.summary(number.format(page.total))}</span>}
      </div>

      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}

      <div className="border border-border bg-card">
        <Table className="min-w-[56rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.columns.referrer}</TableHead>
              <TableHead>{t.columns.friend}</TableHead>
              <TableHead>{t.columns.status}</TableHead>
              <TableHead>{t.columns.reason}</TableHead>
              <TableHead>{t.columns.evidence}</TableHead>
              <TableHead className="pr-4">{t.columns.created}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && page && "opacity-60")}>
            {!items && !list.error && <SkeletonRows columns={COLUMNS} />}
            {items && items.length === 0 && (
              <EmptyRow locale={locale} columns={COLUMNS} message={view.status === "review" && !view.query.trim() ? t.emptyReview : t.empty} onClear={hasFilters ? () => (search.inputProps.onClear(), setParams({ status: null, q: null, row: null, page: null }, "push")) : undefined} />
            )}
            {items?.map((referral) => {
              const reason = reasonKey(referral.reason);
              const onOpen = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open(referral);
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open(referral);
              };
              const needsLook = referral.status === "BLOCKED" || isStale(referral);
              return (
                <TableRow
                  key={referral.id}
                  data-referral-row
                  tabIndex={0}
                  aria-label={t.rowLabel(nameOf(referral.referrer), nameOf(referral.friend))}
                  aria-selected={referral.id === selectedId}
                  className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", referral.id === selectedId && "bg-primary-light hover:bg-primary-light")}
                  onClick={onOpen}
                  onKeyDown={onKey}
                >
                  <TableCell className="max-w-56 py-3 pl-4">
                    <Person party={referral.referrer} />
                  </TableCell>
                  <TableCell className="max-w-56">
                    <Person party={referral.friend} />
                  </TableCell>
                  <TableCell>
                    <ReferralStatusBadge status={referral.status} label={t.status[referral.status]} isAction={needsLook} />
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap text-muted-foreground">{reason ? (reason === "other" ? referral.reason : t.reasons[reason]) : t.noReason}</TableCell>
                  <TableCell className={cn("text-ui whitespace-nowrap tabular-nums", evidenceMet(referral.evidence) ? "text-success" : "text-muted-foreground")}>
                    {referral.evidence.items}/{referral.evidence.minItems} · {referral.evidence.days}/{referral.evidence.minDays}
                  </TableCell>
                  <TableCell className="pr-4 text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(referral.createdAt))}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {page && <UrlTablePagination locale={locale} paging={view.paging} shown={page.items.length} total={page.total} setParams={setParams} defaults={REFERRALS_DEFAULTS} />}

      <ReferralDetailSheet locale={locale} actor={actor} id={selectedId} listed={items?.find((referral) => referral.id === selectedId)} onChanged={list.reload} onClose={() => setParams({ row: null }, "replace")} />
    </div>
  );
}

function Person({ party }: { party: ReferralParty }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-ui font-medium text-foreground" title={nameOf(party)}>{nameOf(party)}</p>
      {party.name && <p className="truncate text-meta text-muted-foreground" title={party.email}>{party.email}</p>}
    </div>
  );
}
