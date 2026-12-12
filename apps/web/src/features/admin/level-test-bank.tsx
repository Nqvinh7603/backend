"use client";

import { AlertTriangle, CircleHelp } from "lucide-react";
import { useCallback, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/features/api/client";
import { levelTestStrings } from "@/features/level-test/strings";
import { questionLevelLabel, type LevelTestArea, type QuestionLevel } from "@/features/level-test/scoring";
import { vietnamDate } from "@/features/pro/protected-answer";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterSelect, GroupCombobox, SegmentedTabs, SkeletonRows, SortSelect, ToolbarSearch, UrlTablePagination } from "./data-table";
import {
  bankQuery,
  discriminationLabel,
  hasBankFilters,
  LT_AREA_TOPICS,
  LT_BANK_DEFAULTS,
  LT_BANK_FLAGS,
  LT_BANK_LEVELS,
  LT_BANK_SORTS,
  LT_BANK_STATUSES,
  LT_RANGES,
  rangeParams,
  readBankView,
  readQuestionParam,
  secondsLabel,
  topicLabel,
  type LtBankPage,
  type LtBankRow,
  type LtBucket,
  type LtProblem,
  type LtProblems,
  type LtThresholds,
} from "./level-test-admin";
import { FlagBadge, LevelTestBankSheet, ToggleNoteForm } from "./level-test-bank-sheet";
import { bankText, type LtBankText } from "./level-test-bank-text";
import { LoadError } from "./list-states";
import { isRowOpenClick } from "./person-detail-format";
import { has, type Actor } from "./rbac";
import { usePagedList } from "./use-paged-list";
import { useResource } from "./use-resource";

const COLUMNS = 7;

// Trang của tab qua route web (thêm chữ câu trắc nghiệm); hàm cấp module để usePagedList không tải lại vô cớ.
async function loadBank(path: string): Promise<LtBankPage> {
  const response = await fetch(path, { headers: { Accept: "application/json" }, cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as LtBankPage;
}

// Tab Đề thi của mục Kiểm tra trình độ (12/12/2026). Vòng 1: mọi câu đề có thể bốc (câu phỏng vấn đã đăng, có trắc nghiệm,
// thuộc 7 mảng), số liệu theo ?range= (mặc định mọi bài), câu cần xem lên đầu; lọc trong URL (?q=&topic=&level=&status=&flag=
// &sort=&page=&size=), bấm dòng mở ngăn chi tiết (?question=<slug>). Bật / tắt cần content.manage (API ghi nhật ký); đề
// không bao giờ bốc câu đã tắt. Cảnh báo khi một ô mảng × cấp của đề thiếu câu. Vòng 2: bài code, bật / tắt như vậy.
export function LevelTestBank({ locale, actor }: { locale: Locale; actor: Actor }) {
  const t = bankText(locale);
  const [params, setParams] = useUrlParams();
  const view = readBankView(params);
  const today = vietnamDate();
  const range = rangeParams(view.range, today).toString();
  const search = useSearchField(view.query, (q, mode) => setParams({ q, page: null }, mode));
  const path = localePath(locale, `/admin/level-test/questions/?${bankQuery(view, today)}`);
  const list = usePagedList<LtBankPage>(path, view.paging, setParams, LT_BANK_DEFAULTS, loadBank);
  const selected = readQuestionParam(params);
  const canManage = has(actor, "content.manage");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const shown = list.data;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const areas = levelTestStrings(locale).areas as Record<string, string>;
  const setFilter = (change: Record<string, string>) => setParams({ ...change, question: null, page: null }, "push", LT_BANK_DEFAULTS);
  const open = (row: LtBankRow) => setParams({ question: row.slug }, "push");
  const clear = () => {
    search.inputProps.onClear();
    setParams({ q: null, topic: null, level: null, status: null, flag: null, page: null, question: null }, "push");
  };
  const { reload } = list;
  const changed = useCallback(() => reload(), [reload]);
  const toggle = async (row: LtBankRow, enabled: boolean) => {
    setBusy(row.slug);
    setToggleError(null);
    try {
      await api(`/admin/level-test/bank/questions/${row.slug}${range ? `?${range}` : ""}`, { method: "PUT", body: { enabled, note: row.note ?? "" } });
      list.reload();
      setVersion((value) => value + 1);
    } catch {
      setToggleError(t.toggleFailed);
    } finally {
      setBusy(null);
    }
  };
  const topicGroups = Object.entries(LT_AREA_TOPICS).map(([area, topics]) => ({ heading: areas[area] ?? area, options: topics.map((topic) => ({ value: topic, label: topicLabel(topic) })) }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <SegmentedTabs label={t.rangeLabel} value={view.range} onChange={(value) => setFilter({ range: value })} options={LT_RANGES.map((value) => ({ value, label: t.ranges[value] }))} />
        <span className="min-w-0 text-meta text-muted-foreground">{t.rangeNote}</span>
        {shown && <RulesHelp t={t} locale={locale} thresholds={shown.thresholds} />}
      </div>

      {shown ? <Counts t={t} number={number} counts={shown.counts} /> : <Skeleton className="h-5 w-80 max-w-full" />}

      {shown && <SlotWarnings t={t} areas={areas} buckets={shown.buckets} questions={shown.thresholds.questions} />}

      <section aria-labelledby="lt-bank-questions" className="flex flex-col gap-4">
        <h2 id="lt-bank-questions" className="sr-only">
          {t.question}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <ToolbarSearch locale={locale} id="admin-level-test-bank-search" className="max-sm:basis-full sm:max-w-72" {...search.inputProps} placeholder={t.search} aria-label={t.search} clearLabel={t.search} />
          <GroupCombobox locale={locale} label={t.topic} value={view.topic} allLabel={t.allTopics} groups={topicGroups} onChange={(topic) => setFilter({ topic })} className="h-9 w-48" />
          <FilterSelect label={t.level} value={view.level} onChange={(level) => setFilter({ level })} options={LT_BANK_LEVELS.map((value) => ({ value, label: value === "all" ? t.all : questionLevelLabel(value) }))} />
          <FilterSelect label={t.status} value={view.status} onChange={(status) => setFilter({ status })} options={LT_BANK_STATUSES.map((value) => ({ value, label: t.statuses[value] }))} />
          <FilterSelect label={t.flag} value={view.flag} onChange={(flag) => setFilter({ flag })} options={LT_BANK_FLAGS.map((value) => ({ value, label: t.flagFilters[value] }))} />
          <SortSelect locale={locale} value={view.sort} className="w-auto min-w-40" onChange={(sort) => setFilter({ sort })} options={LT_BANK_SORTS.map((value) => ({ value, label: t.sorts[value] }))} />
          {shown && <span className="ml-auto text-meta text-muted-foreground tabular-nums">{t.count(number.format(shown.total))}</span>}
        </div>

        {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
        {toggleError && (
          <p role="alert" className="text-meta text-destructive">
            {toggleError}
          </p>
        )}

        <div className="max-w-full overflow-x-auto border border-border bg-card">
          <Table className="min-w-[56rem] table-fixed">
            <colgroup>
              <col />
              <col className="w-24" />
              <col className="w-24" />
              <col className="w-32" />
              <col className="w-28" />
              <col className="w-44" />
              <col className="w-20" />
            </colgroup>
            <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">{t.question}</TableHead>
                <TableHead className="text-right">{t.asked}</TableHead>
                <TableHead className="text-right">{t.right}</TableHead>
                <TableHead className="text-right" title={t.timeHint}>
                  {t.time}
                </TableHead>
                <TableHead className="text-right">{t.discrimination}</TableHead>
                <TableHead>{t.flag}</TableHead>
                <TableHead className="pr-4 text-right">{t.use}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && shown && "opacity-60")}>
              {!shown && !list.error && <SkeletonRows columns={COLUMNS} />}
              {shown?.items.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={hasBankFilters(view) ? t.empty : t.emptyBank} onClear={hasBankFilters(view) ? clear : undefined} />}
              {shown?.items.map((row) => (
                <BankRow key={row.slug} t={t} locale={locale} row={row} isSelected={row.slug === selected} canManage={canManage} isBusy={busy === row.slug} onOpen={open} onToggle={toggle} />
              ))}
            </TableBody>
          </Table>
        </div>

        {shown && <UrlTablePagination locale={locale} paging={view.paging} shown={shown.items.length} total={shown.total} setParams={setParams} defaults={LT_BANK_DEFAULTS} />}
      </section>

      <ProblemsSection t={t} locale={locale} range={range} canManage={canManage} />

      <LevelTestBankSheet locale={locale} slug={selected} range={range} version={version} canManage={canManage} canOpenContent={canManage} onChanged={changed} onClose={() => setParams({ question: null }, "replace")} />
    </div>
  );
}

function BankRow({ t, locale, row, isSelected, canManage, isBusy, onOpen, onToggle }: { t: LtBankText; locale: Locale; row: LtBankRow; isSelected: boolean; canManage: boolean; isBusy: boolean; onOpen: (row: LtBankRow) => void; onToggle: (row: LtBankRow, enabled: boolean) => void }) {
  const title = locale === "vi" ? row.titleVi : row.titleEn;
  const text = row.question ?? title;
  const onClick = (event: MouseEvent<HTMLTableRowElement>) => isRowOpenClick(event.currentTarget, event.target as Element) && onOpen(row);
  const onKey = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onOpen(row);
  };
  const muted = !row.enabled && "text-muted-foreground";
  return (
    <TableRow
      data-bank-row
      tabIndex={0}
      aria-selected={isSelected}
      aria-label={t.rowLabel(title)}
      className={cn("cursor-pointer outline-none focus-visible:bg-item-hover", isSelected && "bg-primary-light hover:bg-primary-light", !row.enabled && !isSelected && "bg-muted/30")}
      onClick={onClick}
      onKeyDown={onKey}
    >
      <TableCell className="py-3 pl-4">
        <p className={cn("truncate text-ui font-medium text-foreground", muted)} title={text}>
          {text}
        </p>
        <p className="truncate text-meta text-muted-foreground" title={row.question ? title : row.slug}>
          {topicLabel(row.topic)} · {questionLevelLabel(row.level as QuestionLevel)}
          {row.question ? ` · ${title}` : ` · ${t.noText}`}
        </p>
        {row.note && (
          <p className="truncate text-meta text-warning" title={row.note}>
            {row.note}
          </p>
        )}
      </TableCell>
      <TableCell className="text-right text-ui tabular-nums text-foreground">{new Intl.NumberFormat(intlLocale(locale)).format(row.asked)}</TableCell>
      <TableCell className="text-right text-ui tabular-nums">
        {row.correctPercent === null ? <span className="text-muted-foreground">—</span> : <span className={cn("font-semibold", row.flag === "too_hard" ? "text-destructive" : row.flag === "too_easy" ? "text-warning" : "text-foreground")}>{row.correctPercent}%</span>}
      </TableCell>
      <TableCell className="text-right text-ui tabular-nums whitespace-nowrap">
        <span className="text-foreground">{secondsLabel(row.averageMillis, locale)}</span>
        {row.timeoutPercent !== null && <span className={cn("block text-meta", row.timeoutPercent > 0 ? "text-warning" : "text-muted-foreground")}>{t.timeout(`${row.timeoutPercent}%`)}</span>}
      </TableCell>
      <TableCell className={cn("text-right text-ui tabular-nums", row.flag === "no_discrimination" ? "font-semibold text-warning" : "text-foreground")}>{discriminationLabel(row.discrimination, locale)}</TableCell>
      <TableCell>
        <FlagBadge t={t} flag={row.flag} />
      </TableCell>
      <TableCell className="pr-4 text-right">
        <Switch checked={row.enabled} disabled={!canManage || isBusy} onCheckedChange={(value) => onToggle(row, value)} aria-label={t.toggleLabel(title)} title={row.enabled ? t.on : t.off} />
      </TableCell>
    </TableRow>
  );
}

function Counts({ t, number, counts }: { t: LtBankText; number: Intl.NumberFormat; counts: LtBankPage["counts"] }) {
  const items = t.counts(number.format(counts.questions), number.format(counts.enabled), number.format(counts.disabled), number.format(counts.problems));
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-ui text-muted-foreground">
      {items.map((item) => (
        <li key={item.key}>
          <span className={cn("font-semibold tabular-nums", item.key === "problems" && counts.problems > 0 ? "text-warning" : item.key === "disabled" && counts.disabled > 0 ? "text-destructive" : "text-foreground")}>{item.value}</span> {item.label}
        </li>
      ))}
    </ul>
  );
}

// "Cách gắn nhãn": ngưỡng lấy từ API (một nguồn với LevelTestBank.java), mở bằng bấm để dùng được cả trên màn cảm ứng.
function RulesHelp({ t, locale, thresholds }: { t: LtBankText; locale: Locale; thresholds: LtThresholds }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="ml-auto h-9 gap-1.5 text-muted-foreground">
          <CircleHelp className="size-4" aria-hidden />
          {t.rulesButton}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] p-4">
        <ul className="flex list-disc flex-col gap-1.5 pl-4 text-meta text-foreground">
          {t.rules(thresholds, discriminationLabel(thresholds.lowDiscrimination, locale)).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function SlotWarnings({ t, areas, buckets, questions }: { t: LtBankText; areas: Record<string, string>; buckets: LtBucket[]; questions: number }) {
  const weak = buckets.filter((bucket) => bucket.state !== "ok").sort((a, b) => (a.state === b.state ? 0 : a.state === "short" ? -1 : 1));
  if (weak.length === 0) return null;
  const slot = (bucket: LtBucket) => `${areas[bucket.area as LevelTestArea] ?? bucket.area} · ${questionLevelLabel(bucket.level as QuestionLevel)}`;
  return (
    <div role="status" className="flex gap-3 border border-warning/40 bg-warning-bg/40 px-4 py-3">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-ui font-semibold text-foreground">{t.warningsTitle}</p>
        <p className="text-meta text-muted-foreground">{t.warningsNote(questions)}</p>
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-meta lg:grid-cols-2">
          {weak.map((bucket) => (
            <li key={`${bucket.area}/${bucket.level}`} className={cn("break-words", bucket.state === "short" ? "text-destructive" : "text-foreground")}>
              {bucket.state === "short" ? t.shortLine(slot(bucket), bucket.enabled, bucket.needed) : t.lowLine(slot(bucket), bucket.enabled)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// --- Vòng 2 ------------------------------------------------------------------------------------------------

function ProblemsSection({ t, locale, range, canManage }: { t: LtBankText; locale: Locale; range: string; canManage: boolean }) {
  const problems = useResource<LtProblems>(`/admin/level-test/bank/problems${range ? `?${range}` : ""}`);
  const [fresh, setFresh] = useState<{ range: string; data: LtProblems } | null>(null);
  const data = fresh && fresh.range === range ? fresh.data : problems.data;
  const number = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 });
  const save = async (problem: LtProblem, enabled: boolean, note: string) => {
    const result = await api<LtProblems>(`/admin/level-test/bank/problems/${problem.slug}${range ? `?${range}` : ""}`, { method: "PUT", body: { enabled, note } });
    setFresh({ range, data: result });
  };
  const enabledTotal = data?.difficulties.reduce((sum, d) => sum + d.enabled, 0) ?? 0;
  const shortDifficulties = data?.difficulties.filter((d) => d.total > 0 && d.enabled === 0) ?? [];
  return (
    <section aria-labelledby="lt-bank-problems" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="lt-bank-problems" className="text-subhead text-foreground">
          {t.problems}
        </h2>
        <p className="max-w-3xl text-meta text-muted-foreground">{t.problemsNote}</p>
      </div>
      {data && data.items.length > 0 && (enabledTotal === 0 || shortDifficulties.length > 0) && (
        <div role="status" className="flex gap-3 border border-warning/40 bg-warning-bg/40 px-4 py-3 text-meta">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <ul className="flex min-w-0 flex-col gap-1">
            {enabledTotal === 0 ? <li className="text-destructive">{t.allProblemsOff}</li> : shortDifficulties.map((d) => <li key={d.difficulty}>{t.difficultyShort(t.difficulties[d.difficulty] ?? d.difficulty)}</li>)}
          </ul>
        </div>
      )}
      {problems.error && !data ? (
        <LoadError locale={locale} message={problems.error} onRetry={problems.reload} />
      ) : (
        <div className="max-w-full overflow-x-auto border border-border bg-card">
          <Table className="min-w-[52rem] table-fixed">
            <colgroup>
              <col />
              <col className="w-24" />
              <col className="w-24" />
              <col className="w-32" />
              <col className="w-28" />
              <col className="w-24" />
              <col className="w-36" />
            </colgroup>
            <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">{t.problem}</TableHead>
                <TableHead>{t.difficulty}</TableHead>
                <TableHead className="text-right">{t.attempts}</TableHead>
                <TableHead className="text-right">{t.passRate}</TableHead>
                <TableHead className="text-right">{t.averageTests}</TableHead>
                <TableHead className="text-right">{t.averageScore}</TableHead>
                <TableHead className="pr-4 text-right">{t.use}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!data && <SkeletonRows rows={4} columns={7} />}
              {data?.items.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="py-10 text-center text-ui text-muted-foreground">
                    {t.problemsEmpty}
                  </TableCell>
                </TableRow>
              )}
              {data?.items.map((problem) => {
                const title = locale === "vi" ? problem.titleVi : problem.titleEn;
                return (
                  <TableRow key={problem.slug} className={cn("hover:bg-transparent", !problem.enabled && "bg-muted/30")}>
                    <TableCell className="py-3 pl-4">
                      <p className={cn("truncate text-ui font-medium text-foreground", !problem.enabled && "text-muted-foreground")} title={title}>
                        {title}
                      </p>
                      <p className="truncate font-mono text-meta text-muted-foreground" title={problem.slug}>
                        {problem.slug}
                        {problem.lab && <span className="ml-1.5 font-sans">· {t.lab}</span>}
                      </p>
                      {problem.note && (
                        <p className="truncate text-meta text-warning" title={problem.note}>
                          {problem.note}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="text-ui text-foreground">{t.difficulties[problem.difficulty] ?? problem.difficulty}</TableCell>
                    <TableCell className="text-right text-ui tabular-nums">{number.format(problem.attempts)}</TableCell>
                    <TableCell className="text-right text-ui tabular-nums">
                      {problem.passRate === null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <>
                          <span className="font-semibold text-foreground">{problem.passRate}%</span>
                          <span className="block text-meta text-muted-foreground">
                            {number.format(problem.allPassed)}/{number.format(problem.attempts)}
                          </span>
                        </>
                      )}
                    </TableCell>
                    <TableCell className="text-right text-ui tabular-nums">{problem.averagePassed === null || problem.averageTotal === null ? <span className="text-muted-foreground">—</span> : `${number.format(problem.averagePassed)}/${number.format(problem.averageTotal)}`}</TableCell>
                    <TableCell className="text-right text-ui tabular-nums">{problem.averageScore === null ? <span className="text-muted-foreground">—</span> : number.format(problem.averageScore)}</TableCell>
                    <TableCell className="pr-4">
                      <ProblemToggle t={t} problem={problem} canManage={canManage} onSave={(enabled, note) => save(problem, enabled, note)} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

// Công tắc của một bài code: bật / tắt ngay ở bảng; nút Ghi chú mở ô ghi chú (cùng khuôn với ngăn chi tiết câu).
function ProblemToggle({ t, problem, canManage, onSave }: { t: LtBankText; problem: LtProblem; canManage: boolean; onSave: (enabled: boolean, note: string) => Promise<void> }) {
  const [isBusy, setBusy] = useState(false);
  const flip = async (enabled: boolean) => {
    setBusy(true);
    try {
      await onSave(enabled, problem.note ?? "");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center justify-end gap-2">
      {canManage && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 px-2 text-meta text-muted-foreground">
              {t.editNote}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-4">
            <ToggleNoteForm t={t} enabled={problem.enabled} note={problem.note} canManage={canManage} placeholder={t.noteProblemPlaceholder} onSave={onSave} />
          </PopoverContent>
        </Popover>
      )}
      <Switch checked={problem.enabled} disabled={!canManage || isBusy} onCheckedChange={(value) => void flip(value)} aria-label={t.toggleLabel(problem.slug)} title={problem.enabled ? t.on : t.off} />
    </div>
  );
}
