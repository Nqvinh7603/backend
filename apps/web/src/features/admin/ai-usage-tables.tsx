"use client";

import Link from "next/link";
import type { KeyboardEvent, MouseEvent } from "react";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { AiSessionSheet } from "./ai-session-sheet";
import { AI_DEFAULTS, AI_SORTS, AI_STATUS_FILTERS, AI_TIER_FILTERS, AI_VIEWS, aiMembersPath, aiSessionsPath, answeredLabel, hasAiFilters, readAiUsageView, readSessionParam, usd, vnd, type AiMemberPage, type AiMemberRow, type AiSessionPage, type AiSessionRow, type AiUsageView } from "./ai-usage-admin";
import { aiText, type AiText } from "./ai-usage-strings";
import { EmptyRow, FilterSelect, SegmentedTabs, SkeletonRows, SortSelect, ToolbarSearch, UrlTablePagination } from "./data-table";
import { LoadError } from "./list-states";
import { isRowOpenClick } from "./person-detail-format";
import { has, type Actor } from "./rbac";
import { pageHref } from "./sections";
import { usePagedList } from "./use-paged-list";

type SetParams = ReturnType<typeof useUrlParams>[1];

// Hai bảng "ai dùng AI" của trang Chi phí AI chấm (13/12/2026): Phiên phỏng vấn (bấm dòng mở ngăn chi tiết, ?session=<id>)
// và Theo thành viên (số câu AI chấm, số câu hỏi Otto hôm nay / 7 / 30 ngày, chi phí trong khoảng). Phân trang như bảng Người
// dùng (?page=&size=), bộ lọc trong URL. Hỏi Otto chỉ có số đếm và chi phí: chữ câu hỏi giữ ẩn danh.
export function AiUsageTables({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = aiText(locale);
  const [params, setParams] = useUrlParams();
  const view = readAiUsageView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const setFilter = (change: Record<string, string>) => setParams({ ...change, session: null, page: null }, "push", AI_DEFAULTS);
  const clear = () => {
    search.inputProps.onClear();
    setParams({ q: null, tier: null, status: null, from: null, to: null, page: null, session: null }, "push");
  };
  const canOpenPerson = has(actor, "users.read");

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs label={t.viewsLabel} value={view.view} onChange={(next) => setFilter({ view: next })} options={AI_VIEWS.map((value) => ({ value, label: t.views[value] }))} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-ai-usage-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.tier} value={view.tier} onChange={(tier) => setFilter({ tier })} options={AI_TIER_FILTERS.map((value) => ({ value, label: t.tiers[value] }))} />
        {view.view === "sessions" && <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={AI_STATUS_FILTERS.map((value) => ({ value, label: t.statusFilters[value] }))} />}
        <DateRangePicker locale={locale} aria-label={t.dates} placeholder={t.dates} from={view.from} to={view.to} onChange={({ from, to }) => setFilter({ from, to })} className="h-9 w-auto min-w-[11rem] max-w-full md:h-9" />
        {view.view === "members" && <SortSelect locale={locale} value={view.sort} onChange={(sort) => setFilter({ sort })} options={AI_SORTS.map((value) => ({ value, label: t.sorts[value] }))} />}
      </div>
      {view.view === "sessions" ? (
        <SessionsTable locale={locale} t={t} view={view} setParams={setParams} canOpenPerson={canOpenPerson} selectedId={readSessionParam(params)} onClear={hasAiFilters(view) ? clear : undefined} />
      ) : (
        <MembersTable locale={locale} t={t} view={view} setParams={setParams} canOpenPerson={canOpenPerson} onClear={hasAiFilters(view) ? clear : undefined} />
      )}
      <p className="text-meta text-muted-foreground">
        {t.ottoNote} {t.vndNote}
      </p>
    </section>
  );
}

const SESSION_COLUMNS = 7;

function SessionsTable({ locale, t, view, setParams, canOpenPerson, selectedId, onClear }: { locale: Locale; t: AiText; view: AiUsageView; setParams: SetParams; canOpenPerson: boolean; selectedId: number | null; onClear?: () => void }) {
  const list = usePagedList<AiSessionPage>(aiSessionsPath(view), view.paging, setParams, AI_DEFAULTS);
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const open = (row: AiSessionRow) => setParams({ session: String(row.id) }, "push");

  return (
    <>
      {shown && <p className="text-meta text-muted-foreground tabular-nums">{t.sessionCount(number.format(shown.total))}</p>}
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[60rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.time}</TableHead>
              <TableHead>{t.member}</TableHead>
              <TableHead>{t.tierAt}</TableHead>
              <TableHead>{t.levelTopic}</TableHead>
              <TableHead className="text-right">{t.answered}</TableHead>
              <TableHead className="text-right">{t.average}</TableHead>
              <TableHead className="pr-4 text-right">{t.cost}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={SESSION_COLUMNS} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={SESSION_COLUMNS} message={t.emptySessions} onClear={onClear} />}
            {shown?.items.map((row) => {
              const isSelected = row.id === selectedId;
              const isDeleted = row.status === "DELETED";
              const onClick = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open(row);
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open(row);
              };
              return (
                <TableRow key={row.id} data-ai-session-row tabIndex={0} aria-selected={isSelected} aria-label={t.rowLabel(row.name || row.email)} className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", isSelected && "bg-primary-light hover:bg-primary-light")} onClick={onClick} onKeyDown={onKey}>
                  <TableCell className="py-3 pl-4 text-ui whitespace-nowrap tabular-nums">
                    <span className="text-foreground">{time.format(new Date(row.createdAt))}</span>
                    <span className={cn("block text-meta", isDeleted ? "text-destructive" : "text-muted-foreground")}>{t.statuses[row.status]}</span>
                  </TableCell>
                  <TableCell className="max-w-64">
                    <MemberCell locale={locale} userId={row.userId} name={row.name} email={row.email} canOpenPerson={canOpenPerson} />
                  </TableCell>
                  <TableCell className="text-ui font-semibold text-muted-foreground">{row.tier}</TableCell>
                  <TableCell className="max-w-56 text-ui">
                    <p className="truncate text-foreground" title={row.topic ?? undefined}>{row.topic || "—"}</p>
                    <p className="text-meta text-muted-foreground">{[row.level, row.lang].filter(Boolean).join(" · ")}</p>
                  </TableCell>
                  <TableCell className="text-right text-ui tabular-nums">{answeredLabel(row)}</TableCell>
                  <TableCell className="text-right text-ui tabular-nums">{row.average != null ? row.average.toFixed(1) : "—"}</TableCell>
                  <TableCell className="pr-4 text-right text-ui whitespace-nowrap tabular-nums">
                    <span className="text-foreground">{usd(row.costUsd)}</span>
                    <span className="block text-meta text-muted-foreground">≈ {vnd(row.costUsd, locale)}</span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={AI_DEFAULTS} />}
      <AiSessionSheet locale={locale} sessionId={selectedId} canOpenPerson={canOpenPerson} onClose={() => setParams({ session: null }, "replace")} />
    </>
  );
}

const MEMBER_COLUMNS = 6;

function MembersTable({ locale, t, view, setParams, canOpenPerson, onClear }: { locale: Locale; t: AiText; view: AiUsageView; setParams: SetParams; canOpenPerson: boolean; onClear?: () => void }) {
  const list = usePagedList<AiMemberPage>(aiMembersPath(view), view.paging, setParams, AI_DEFAULTS);
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", timeZone: "UTC" });
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const costLabel = shown ? t.costRange(day.format(new Date(shown.from)), day.format(new Date(shown.to))) : t.cost;

  return (
    <>
      {shown && <p className="text-meta text-muted-foreground tabular-nums">{t.memberCount(number.format(shown.total))}</p>}
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[60rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.member}</TableHead>
              <TableHead>{t.lastTier}</TableHead>
              <TableHead className="text-right">
                {t.answers}
                <span className="block text-meta font-normal text-muted-foreground">{t.windows}</span>
              </TableHead>
              <TableHead className="text-right">
                {t.otto}
                <span className="block text-meta font-normal text-muted-foreground">{t.windows}</span>
              </TableHead>
              <TableHead className="text-right">{costLabel}</TableHead>
              <TableHead className="pr-4 text-right">{t.lastUsed}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={MEMBER_COLUMNS} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={MEMBER_COLUMNS} message={t.emptyMembers} onClear={onClear} />}
            {shown?.items.map((row) => (
              <MemberRowView key={row.userId} locale={locale} row={row} canOpenPerson={canOpenPerson} time={time} />
            ))}
          </TableBody>
        </Table>
      </div>
      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={AI_DEFAULTS} />}
    </>
  );
}

function MemberRowView({ locale, row, canOpenPerson, time }: { locale: Locale; row: AiMemberRow; canOpenPerson: boolean; time: Intl.DateTimeFormat }) {
  const counts = (today: number, week: number, month: number) => `${today} / ${week} / ${month}`;
  return (
    <TableRow>
      <TableCell className="max-w-64 py-3 pl-4">
        <MemberCell locale={locale} userId={row.userId} name={row.name} email={row.email} canOpenPerson={canOpenPerson} />
      </TableCell>
      <TableCell className="text-ui font-semibold text-muted-foreground">{row.tier ?? "—"}</TableCell>
      <TableCell className="text-right text-ui tabular-nums">{counts(row.answersToday, row.answers7d, row.answers30d)}</TableCell>
      <TableCell className="text-right text-ui tabular-nums">{counts(row.ottoToday, row.otto7d, row.otto30d)}</TableCell>
      <TableCell className="text-right text-ui whitespace-nowrap tabular-nums">
        <span className="text-foreground">{usd(row.costUsd)}</span>
        <span className="block text-meta text-muted-foreground">≈ {vnd(row.costUsd, locale)}</span>
      </TableCell>
      <TableCell className="pr-4 text-right text-ui whitespace-nowrap text-muted-foreground tabular-nums">{row.lastUsedAt ? time.format(new Date(row.lastUsedAt)) : "—"}</TableCell>
    </TableRow>
  );
}

function MemberCell({ locale, userId, name, email, canOpenPerson }: { locale: Locale; userId: number; name?: string | null; email: string; canOpenPerson: boolean }) {
  const primary = name || email;
  return (
    <div className="min-w-0">
      {canOpenPerson ? (
        <Link href={pageHref(locale, "people", { user: String(userId) })} className="block truncate text-ui font-medium text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" title={primary}>
          {primary}
        </Link>
      ) : (
        <p className="truncate text-ui font-medium text-foreground" title={primary}>{primary}</p>
      )}
      {name && <p className="truncate text-meta text-muted-foreground" title={email}>{email}</p>}
    </div>
  );
}
