"use client";

import { Code, RotateCcw, Wrench } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { localePath, type Locale } from "@/lib/i18n";
import { useSearchField } from "@/lib/use-search-field";
import { patchSearch, type HistoryMode } from "@/lib/url-state";
import { applyFilters, emptyFilters, hasActiveFilters, readFilters, STATUSES, type ExerciseStatus, type PracticeFilters } from "./filters";
import { ActiveFilters, EmptyResult, ExerciseRow, FilterPopover, GroupHeader, ProgressSummary, ROWS, Toolbar } from "./list-ui";
import { usePracticeStatus } from "./practice-status";
import { groupItems, levelProgress } from "./progress-groups";
import { practiceStrings } from "./strings";
import { DIFFICULTIES, KINDS, type PracticeSummary } from "./types";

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

// Danh sách bài Java: thanh công cụ (ngôn ngữ ở ToolbarLead, ô tìm, Bộ lọc: trạng thái / loại bài / chủ đề), dòng tiến độ
// có ba nút độ khó, hàng lọc đang áp, rồi các nhóm theo chủ đề (nền tảng trước), trong nhóm xếp dễ → khó.
// Khách: không có trạng thái, dòng tiến độ chỉ đếm bài và mời đăng nhập. Thành viên Pro: không hiện nhãn Pro.
export function PracticeView({ locale, items, topics, filters = emptyFilters, onChange }: Props & { filters?: PracticeFilters; onChange?: (patch: Partial<PracticeFilters>, mode?: HistoryMode) => void }) {
  const text = practiceStrings(locale);
  const { statusOf, failed, retry, phase, isPro } = usePracticeStatus();
  const shown = useMemo(() => applyFilters(items, filters, statusOf), [items, filters, statusOf]);
  const isDone = useCallback((item: PracticeSummary) => statusOf(item.slug) === "done", [statusOf]);
  const levels = useMemo(() => levelProgress(items, (item) => item.difficulty, isDone), [items, isDone]);
  const topicName = useMemo(() => new Map(topics.map((item) => [item.value, item.label])), [topics]);
  const groups = useMemo(() => groupItems(easyFirst(shown), (item) => item.topic, isDone, TOPIC_ORDER), [shown, isDone]);
  const search = useSearchField(filters.q, (q, mode) => onChange?.({ q }, mode));
  const summary = phase === "ready" ? "ready" : phase === "guest" ? "guest" : "loading";
  const next = encodeURIComponent(localePath(locale, "/project/"));
  const chips = [
    filters.status && { key: "status", label: text.status[filters.status], patch: { status: "" as const } },
    filters.kind && { key: "kind", label: text.kind[filters.kind], patch: { kind: "" as const } },
    filters.topic && { key: "topic", label: topicName.get(filters.topic) ?? filters.topic, patch: { topic: "" } },
  ].filter((chip) => !!chip);

  return (
    <div className="@container">
      <div role="search" aria-label={text.filters.label}>
        <Toolbar
          search={<SearchInput {...search.inputProps} placeholder={text.list.search} aria-label={text.list.search} clearLabel={text.list.searchClear} inputClassName="h-9 bg-card" disabled={!onChange} />}
          filter={
            <FilterPopover
              disabled={!onChange}
              labels={{ button: text.filters.button, apply: text.filters.apply, clear: text.clear }}
              onApply={(values) => onChange?.({ status: values.status as PracticeFilters["status"], kind: values.kind as PracticeFilters["kind"], topic: values.topic })}
              groups={[
                { key: "status", label: text.filters.status, value: filters.status, options: [{ value: "", label: text.filters.all }, ...STATUSES.map((value) => ({ value, label: text.status[value] }))] },
                { key: "kind", label: text.filters.kind, value: filters.kind, options: [{ value: "", label: text.filters.allKinds }, ...KINDS.map((value) => ({ value, label: text.kind[value] }))] },
                { key: "topic", label: text.filters.topic, value: filters.topic, options: [{ value: "", label: text.filters.allTopics }, ...topics] },
              ]}
            />
          }
        />
      </div>

      <div className="mt-3">
        <ProgressSummary state={summary} levels={levels} names={text.difficulty} active={filters.difficulty} onPick={onChange && ((difficulty) => onChange({ difficulty }))} labels={{ done: text.progress, total: text.list.total, group: text.list.levels, filter: text.list.levelFilter }}>
          {phase === "guest" && (
            <Link href={`${localePath(locale, "/login/")}?next=${next}`} prefetch={false} className="inline-flex min-h-6 items-center text-meta font-semibold text-primary underline-offset-4 hover:underline">
              {text.list.guestSave}
            </Link>
          )}
        </ProgressSummary>
        <ActiveFilters isActive={hasActiveFilters(filters)} shown={text.shown(shown.length, items.length)} onClear={() => onChange?.(emptyFilters)} clearLabel={text.clear} chips={chips.map((chip) => ({ key: chip.key, label: chip.label, removeLabel: text.filters.remove(chip.label), onRemove: () => onChange?.(chip.patch) }))} />
      </div>
      {failed && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-2.5">
          <p className="text-desc text-destructive">{text.statusError}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            <RotateCcw />
            {text.retry}
          </Button>
        </div>
      )}

      {groups.length ? (
        groups.map((group) => (
          <section key={group.key} className="mt-4" aria-labelledby={`topic-${group.key}`}>
            <GroupHeader id={`topic-${group.key}`} title={topicName.get(group.key) ?? group.key} tally={group} showProgress={summary === "ready"} text={summary === "ready" ? text.list.group(group.done, group.total) : String(group.total)} />
            <ol className={ROWS}>
              {group.items.map((item) => (
                <Row key={item.slug} locale={locale} item={item} status={statusOf(item.slug)} loading={summary === "loading"} isPro={isPro} />
              ))}
            </ol>
          </section>
        ))
      ) : (
        <EmptyResult text={text.empty} />
      )}
    </div>
  );
}

// Thứ tự nhóm chủ đề: nền tảng trước (giống lộ trình), chủ đề lạ xếp cuối.
const TOPIC_ORDER = ["java-core", "oop-design", "dsa", "database", "api-web", "spring", "concurrency", "security", "devops-tooling", "messaging", "system-design"];

// Trong một chủ đề: dễ → khó, cùng độ khó thì theo thứ tự bài.
const easyFirst = (items: PracticeSummary[]) => [...items].sort((a, b) => DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty) || a.order - b.order);

const KIND_ICON = { write: <Code className="size-3.5" aria-hidden="true" />, "fix-ai": <Wrench className="size-3.5" aria-hidden="true" /> };

const Row = memo(function Row({ locale, item, status, loading, isPro }: { locale: Locale; item: PracticeSummary; status: ExerciseStatus | undefined; loading: boolean; isPro: boolean }) {
  const text = practiceStrings(locale);
  return (
    <ExerciseRow
      href={localePath(locale, `/practice/${item.slug}/`)}
      title={item.title}
      status={status}
      statusLabel={status ? text.status[status] : undefined}
      loading={loading}
      badge={!isPro && item.access !== "free" ? (item.access === "pro_only" ? text.proOnly : text.pro) : undefined}
      tag={item.lab ? text.lab : undefined}
      kind={{ label: text.kind[item.kind], icon: KIND_ICON[item.kind] }}
      difficulty={item.difficulty}
      difficultyLabel={text.difficulty[item.difficulty]}
      minutes={text.minutes(item.minutes)}
    />
  );
});
