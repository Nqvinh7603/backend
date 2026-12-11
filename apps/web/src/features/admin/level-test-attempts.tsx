"use client";

import { ShieldCheck } from "lucide-react";
import type { KeyboardEvent, MouseEvent } from "react";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDuration } from "@/features/level-test/scoring";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterSelect, SkeletonRows, ToolbarSearch, UrlTablePagination } from "./data-table";
import { LevelTestAttemptSheet, levelName, ltText } from "./level-test-attempt-sheet";
import { attemptsPath, codeState, hasAttemptFilters, LT_ATTEMPTS_DEFAULTS, LT_LEVELS, LT_STATUSES, LT_TIERS, LT_YES_NO, readAttemptParam, readAttemptsView, type LtPage, type LtRow } from "./level-test-admin";
import { LoadError } from "./list-states";
import { isRowOpenClick } from "./person-detail-format";
import { has, type Actor } from "./rbac";
import { usePagedList } from "./use-paged-list";

const COLUMNS = 7;

// Tab Bài làm của mục Kiểm tra trình độ (11/12/2026): mọi bài, mới nhất trước, như bảng Người dùng (‹ 1 2 3 ›, ?page=&size=).
// Lọc trong URL: ?q= (email / tên), ?level=, ?verified=, ?flagged=, ?tier=, ?status=, ?from=&to= (ngày bắt đầu). Bấm dòng
// (Enter / Space khi dòng có focus) mở ngăn chi tiết (?attempt=<id>); mỗi lần mở API ghi nhật ký level_test.attempt.view.
export function LevelTestAttempts({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = ltText(locale);
  const [params, setParams] = useUrlParams();
  const view = readAttemptsView(params);
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const list = usePagedList<LtPage>(attemptsPath(view), view.paging, setParams, LT_ATTEMPTS_DEFAULTS);
  const selectedId = readAttemptParam(params);
  const setFilter = (change: Record<string, string>) => setParams({ ...change, attempt: null, page: null }, "push", LT_ATTEMPTS_DEFAULTS);
  const open = (row: LtRow) => setParams({ attempt: String(row.id) }, "push");
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const time = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Ho_Chi_Minh" });
  const clear = () => {
    search.inputProps.onClear();
    setParams({ q: null, level: null, verified: null, flagged: null, tier: null, status: null, from: null, to: null, page: null, attempt: null }, "push");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-level-test-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
        <FilterSelect label={t.level} value={view.level} onChange={(level) => setFilter({ level })} options={LT_LEVELS.map((value) => ({ value, label: value === "all" ? t.all : levelName(value) }))} />
        <FilterSelect label={t.verified} value={view.verified} onChange={(verified) => setFilter({ verified })} options={LT_YES_NO.map((value) => ({ value, label: t.yesNo[value] }))} />
        <FilterSelect label={t.flagged} value={view.flagged} onChange={(flagged) => setFilter({ flagged })} options={LT_YES_NO.map((value) => ({ value, label: t.yesNo[value] }))} />
        <FilterSelect label={t.tier} value={view.tier} onChange={(tier) => setFilter({ tier })} options={LT_TIERS.map((value) => ({ value, label: t.tiers[value] }))} />
        <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={LT_STATUSES.map((value) => ({ value, label: t.statuses[value] }))} />
        <DateRangePicker locale={locale} aria-label={t.dates} placeholder={t.dates} from={view.from} to={view.to} onChange={({ from, to }) => setFilter({ from, to })} className="h-9 w-auto min-w-[11rem] max-w-full md:h-9" />
        {shown && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.count(number.format(shown.total))}</span>}
      </div>

      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}

      <div className="max-w-full overflow-x-auto border border-border bg-card">
        <Table className="min-w-[64rem]">
          <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">{t.member}</TableHead>
              <TableHead>{t.tier}</TableHead>
              <TableHead>{t.started}</TableHead>
              <TableHead>{t.duration}</TableHead>
              <TableHead>{t.round1}</TableHead>
              <TableHead>{t.round2}</TableHead>
              <TableHead className="pr-4">{t.result}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
            {!shown && !list.error && <SkeletonRows columns={COLUMNS} />}
            {shown?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={t.empty} onClear={hasAttemptFilters(view) ? clear : undefined} />}
            {shown?.items.map((row) => {
              const isSelected = row.id === selectedId;
              const code = codeState(row);
              const onClick = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && open(row);
              const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                open(row);
              };
              return (
                <TableRow
                  key={row.id}
                  data-attempt-row
                  tabIndex={0}
                  aria-selected={isSelected}
                  aria-label={t.rowLabel(row.name || row.email)}
                  className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", isSelected && "bg-primary-light hover:bg-primary-light")}
                  onClick={onClick}
                  onKeyDown={onKey}
                >
                  <TableCell className="max-w-60 py-3 pl-4">
                    <p className="truncate text-ui font-medium text-foreground" title={row.name ?? row.email}>{row.name || row.email}</p>
                    {row.name && <p className="truncate text-meta text-muted-foreground" title={row.email}>{row.email}</p>}
                  </TableCell>
                  <TableCell className="text-ui font-semibold uppercase text-muted-foreground">{row.tier}</TableCell>
                  <TableCell className="text-ui whitespace-nowrap text-muted-foreground tabular-nums">{time.format(new Date(row.startedAt))}</TableCell>
                  <TableCell className="text-ui whitespace-nowrap tabular-nums">
                    {row.finishedAt ? (
                      <>
                        <span className="text-foreground">{row.seconds !== null ? formatDuration(row.seconds) : "—"}</span>
                        <span className="block text-meta text-muted-foreground">{time.format(new Date(row.finishedAt))}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">{t.statuses[row.status]}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap tabular-nums">
                    {row.mcqScore !== null ? (
                      <>
                        <span className="font-semibold text-foreground">{row.mcqScore}</span>
                        <span className="text-muted-foreground"> · {row.mcqLevel ? levelName(row.mcqLevel) : ""}</span>
                        <span className="block text-meta text-muted-foreground">{t.correctOf(row.mcqCorrect ?? 0, row.total)}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-ui whitespace-nowrap tabular-nums">
                    {code.kind === "none" ? <span className="text-muted-foreground">—</span> : code.kind === "open" ? <span className="text-muted-foreground">{t.codeOpen}</span> : <span className={code.total > 0 && code.passed === code.total ? "font-semibold text-success" : "text-foreground"}>{t.tests(code.passed, code.total)}</span>}
                  </TableCell>
                  <TableCell className="pr-4 text-ui">
                    {row.status === "done" && row.score !== null ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                        <span className="font-semibold text-foreground">{row.score}</span>
                        <span className="text-muted-foreground">· {row.level ? levelName(row.level) : ""}</span>
                        {row.verified && <ShieldCheck className="size-4 text-success" aria-label={t.verifiedMark} />}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                    {row.flags.length > 0 && <span className="block text-meta text-destructive">{row.flags.map((flag) => t.flagNames[flag] ?? flag).join(", ")}</span>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={LT_ATTEMPTS_DEFAULTS} />}

      <LevelTestAttemptSheet locale={locale} attemptId={selectedId} canOpenPerson={has(actor, "users.read")} onClose={() => setParams({ attempt: null }, "replace")} />
    </div>
  );
}
