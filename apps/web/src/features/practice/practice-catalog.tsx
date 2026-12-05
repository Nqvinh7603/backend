"use client";

import { Bot, LockKeyhole, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { localePath, type Locale } from "@/lib/i18n";
import { useSearchField } from "@/lib/use-search-field";
import { patchSearch, type HistoryMode } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { DifficultyMeter } from "./difficulty-meter";
import { applyFilters, emptyFilters, hasActiveFilters, readFilters, STATUSES, type ExerciseStatus, type PracticeFilters } from "./filters";
import { ChipGroup, GroupHeader, LevelCards, StatusIcon, Toolbar } from "./list-ui";
import { usePracticeStatus } from "./practice-status";
import { groupItems, levelProgress } from "./progress-groups";
import { practiceStrings } from "./strings";
import { KINDS, type PracticeSummary } from "./types";

type Topic = { value: string; label: string };
type Props = { locale: Locale; items: PracticeSummary[]; topics: Topic[] };

// Bộ lọc đọc và ghi query string; mỗi lần đổi là một bước Back (pushState). Khung tĩnh (chưa chạy JS) là PracticeView.
export function PracticeCatalog(props: Props) {
  const params = useSearchParams();
  const topics = useMemo(() => props.topics.map((topic) => topic.value), [props.topics]);
  const filters = readFilters(params, topics);
  const update = useCallback((patch: Partial<PracticeFilters>, mode: HistoryMode = "push") => {
    const next = patchSearch(window.location.search, patch);
    if (next === window.location.search) return;
    const url = `${window.location.pathname}${next}${window.location.hash}`;
    if (mode === "replace") window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);
  return <PracticeView {...props} filters={filters} onChange={update} />;
}

// Danh sách bài Java: ba thẻ tiến độ theo độ khó (bấm để lọc), một thanh công cụ (ô tìm + chip trạng thái, loại bài,
// chủ đề), rồi các nhóm theo chủ đề, mỗi nhóm có x/y đã xong. Trạng thái chưa tải thì thẻ / nhóm tính 0 đã xong.
export function PracticeView({ locale, items, topics, filters = emptyFilters, onChange }: Props & { filters?: PracticeFilters; onChange?: (patch: Partial<PracticeFilters>, mode?: HistoryMode) => void }) {
  const text = practiceStrings(locale);
  const { statusOf, failed, retry } = usePracticeStatus();
  const shown = useMemo(() => applyFilters(items, filters, statusOf), [items, filters, statusOf]);
  const isDone = useCallback((item: PracticeSummary) => statusOf(item.slug) === "done", [statusOf]);
  const levels = useMemo(() => levelProgress(items, (item) => item.difficulty, isDone), [items, isDone]);
  const topicName = useMemo(() => new Map(topics.map((item) => [item.value, item.label])), [topics]);
  const groups = useMemo(() => groupItems(shown, (item) => item.topic, isDone, TOPIC_ORDER), [shown, isDone]);
  const search = useSearchField(filters.q, (q, mode) => onChange?.({ q }, mode));
  const set = <K extends keyof PracticeFilters>(key: K) => (value: PracticeFilters[K]) => onChange?.({ [key]: value });

  return (
    <div>
      <LevelCards label={text.list.levels} levels={levels} names={text.difficulty} count={text.list.count} filterLabel={text.list.levelFilter} active={filters.difficulty} onPick={onChange && set("difficulty")} />

      <div role="search" aria-label={text.filters.label} className="mt-4">
        <Toolbar search={<SearchInput {...search.inputProps} placeholder={text.list.search} aria-label={text.list.search} clearLabel={text.list.searchClear} inputClassName="h-9 bg-card" disabled={!onChange} />}>
          <ChipGroup label={text.filters.status} value={filters.status} onChange={set("status")} disabled={!onChange} chips={[{ value: "", label: text.filters.all }, ...STATUSES.map((value) => ({ value, label: text.status[value] }))]} />
          <ChipGroup label={text.filters.kind} value={filters.kind} onChange={set("kind")} disabled={!onChange} chips={[{ value: "", label: text.filters.allKinds }, ...KINDS.map((value) => ({ value, label: text.kind[value] }))]} />
        </Toolbar>
        <div className="mt-2 -mx-1 overflow-x-auto px-1 scrollbar-clean">
          <ChipGroup label={text.filters.topic} value={filters.topic} onChange={set("topic")} disabled={!onChange} chips={[{ value: "", label: text.filters.allTopics }, ...topics]} />
        </div>
      </div>

      <div className="mt-3 flex h-6 items-center justify-between gap-4">
        <p className="text-meta text-muted-foreground tabular-nums" aria-live="polite">
          {text.shown(shown.length, items.length)}
        </p>
        {hasActiveFilters(filters) && (
          <button type="button" onClick={() => onChange?.(emptyFilters)} className="inline-flex min-h-6 cursor-pointer items-center text-meta font-semibold text-primary underline-offset-4 hover:underline">
            {text.clear}
          </button>
        )}
      </div>
      {failed && (
        <div role="alert" className="mt-2 flex flex-wrap items-center justify-between gap-3 bg-destructive/10 px-4 py-2.5">
          <p className="text-desc text-destructive">{text.statusError}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            <RotateCcw />
            {text.retry}
          </Button>
        </div>
      )}

      {groups.length ? (
        groups.map((group) => (
          <section key={group.key} className="mt-6" aria-labelledby={`topic-${group.key}`}>
            <GroupHeader id={`topic-${group.key}`} title={topicName.get(group.key) ?? group.key} tally={group} text={text.list.group(group.done, group.total)} />
            <ol>
              {group.items.map((item) => (
                <Row key={item.slug} locale={locale} item={item} status={statusOf(item.slug)} />
              ))}
            </ol>
          </section>
        ))
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-y border-border py-4">
          <p className="text-ui text-muted-foreground">{text.empty}</p>
          <Button variant="outline" size="sm" onClick={() => onChange?.(emptyFilters)}>
            {text.clear}
          </Button>
        </div>
      )}
    </div>
  );
}

// Thứ tự nhóm chủ đề: nền tảng trước (giống lộ trình), chủ đề lạ xếp cuối.
const TOPIC_ORDER = ["java-core", "oop-design", "dsa", "database", "api-web", "spring", "concurrency", "security", "devops-tooling", "system-design"];

const Row = memo(function Row({ locale, item, status }: { locale: Locale; item: PracticeSummary; status: ExerciseStatus | undefined }) {
  const text = practiceStrings(locale);
  return (
    <li className="border-b border-border">
      <Link href={localePath(locale, `/practice/${item.slug}/`)} prefetch={false} className="group grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3 py-3.5 transition-colors hover:bg-item-hover sm:grid-cols-[1.25rem_minmax(0,1fr)_auto] sm:px-2">
        <StatusIcon status={status} label={status ? text.status[status] : undefined} />
        <span className="min-w-0">
          <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">{item.title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
            <span className={cn("inline-flex items-center gap-1", item.kind === "fix-ai" && "text-foreground")}>
              {item.kind === "fix-ai" && <Bot className="size-3.5" aria-hidden="true" />}
              {text.kind[item.kind]}
            </span>
            {item.lab && <span>{text.lab}</span>}
            {item.access !== "free" && (
              <span className="inline-flex items-center gap-1">
                <LockKeyhole className="size-3" aria-hidden="true" />
                {item.access === "pro_only" ? text.proOnly : text.pro}
              </span>
            )}
            <span className="inline-flex gap-x-4 sm:hidden">
              <DifficultyMeter difficulty={item.difficulty} label={text.difficulty[item.difficulty]} />
              <span className="tabular-nums">{text.minutes(item.minutes)}</span>
            </span>
          </span>
        </span>
        <span className="hidden items-center gap-4 pt-0.5 whitespace-nowrap sm:flex">
          <DifficultyMeter difficulty={item.difficulty} label={text.difficulty[item.difficulty]} className="w-14" />
          <span className="w-14 text-right text-meta text-muted-foreground tabular-nums">{text.minutes(item.minutes)}</span>
        </span>
      </Link>
    </li>
  );
});
