"use client";

import { Bot, Check, Circle, CircleDot, LockKeyhole, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/features/auth/current-user";
import { fetchExercises, type ExerciseSummary } from "@/features/coderun/api";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { patchSearch } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { DifficultyMeter } from "./difficulty-meter";
import { applyFilters, emptyFilters, hasActiveFilters, readFilters, STATUSES, type ExerciseStatus, type PracticeFilters } from "./filters";
import { practiceStrings } from "./strings";
import { DIFFICULTIES, KINDS, type PracticeSummary } from "./types";

type Topic = { value: string; label: string };
type Props = { locale: Locale; items: PracticeSummary[]; topics: Topic[] };

const ALL = "__all";

// Bộ lọc đọc và ghi query string; mỗi lần đổi là một bước Back (pushState). Khung tĩnh (chưa chạy JS) là PracticeView.
export function PracticeCatalog(props: Props) {
  const params = useSearchParams();
  const topics = useMemo(() => props.topics.map((topic) => topic.value), [props.topics]);
  const filters = readFilters(params, topics);
  const update = useCallback(
    (patch: Partial<PracticeFilters>) => {
      const next = patchSearch(window.location.search, patch);
      if (next !== window.location.search) window.history.pushState(null, "", `${window.location.pathname}${next}${window.location.hash}`);
    },
    [],
  );
  return <PracticeView {...props} filters={filters} onChange={update} />;
}

// Trạng thái từng bài của thành viên: một lần gọi GET /api/code/exercises (API đọc tiến độ bằng một câu truy vấn),
// gộp với dấu "đã giải" trong kho tiến độ của trình duyệt.
function useStatuses(locale: Locale) {
  const { user } = useCurrentUser();
  const [remote, setRemote] = useState<Map<string, ExerciseSummary> | null | "error">(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchExercises(locale)
      .then((list) => alive && setRemote(new Map(list.map((item) => [item.slug, item]))))
      .catch(() => alive && setRemote("error"));
    return () => {
      alive = false;
    };
  }, [locale, user, attempt]);
  const store = useProgress();
  const isHydrated = useHydrated();
  const statusOf = useCallback(
    (slug: string): ExerciseStatus | undefined => {
      if (isHydrated && store.solved?.[slug]) return "done";
      if (!remote || remote === "error") return undefined;
      const item = remote.get(slug);
      if (item?.progress.solved || item?.solved) return "done";
      return item?.progress.attempted ? "attempted" : "todo";
    },
    [isHydrated, remote, store.solved],
  );
  const retry = () => (setRemote(null), setAttempt((value) => value + 1));
  return { statusOf, failed: remote === "error", ready: remote !== null && remote !== "error", retry };
}

export function PracticeView({ locale, items, topics, filters = emptyFilters, onChange }: Props & { filters?: PracticeFilters; onChange?: (patch: Partial<PracticeFilters>) => void }) {
  const text = practiceStrings(locale);
  const { statusOf, failed, ready, retry } = useStatuses(locale);
  const { topic, difficulty, kind, status } = filters;
  const shown = useMemo(() => applyFilters(items, { topic, difficulty, kind, status }, statusOf), [items, topic, difficulty, kind, status, statusOf]);
  const done = ready ? items.filter((item) => statusOf(item.slug) === "done").length : null;
  const topicName = useMemo(() => new Map(topics.map((item) => [item.value, item.label])), [topics]);
  const pick = (key: keyof PracticeFilters) => (value: string) => onChange?.({ [key]: value === ALL ? "" : value });

  return (
    <div>
      <div role="group" aria-label={text.filters.label} className="grid grid-cols-2 gap-2 border border-border bg-card p-3 md:grid-cols-4">
        <FilterSelect label={text.filters.topic} value={topic} allLabel={text.filters.allTopics} onValueChange={pick("topic")} disabled={!onChange} items={topics} />
        <FilterSelect label={text.filters.difficulty} value={difficulty} allLabel={text.filters.allDifficulties} onValueChange={pick("difficulty")} disabled={!onChange} items={DIFFICULTIES.map((value) => ({ value, label: text.difficulty[value] }))} />
        <FilterSelect label={text.filters.kind} value={kind} allLabel={text.filters.allKinds} onValueChange={pick("kind")} disabled={!onChange} items={KINDS.map((value) => ({ value, label: text.kind[value] }))} />
        <FilterSelect label={text.filters.status} value={status} allLabel={text.filters.allStatuses} onValueChange={pick("status")} disabled={!onChange} items={STATUSES.map((value) => ({ value, label: text.status[value] }))} />
      </div>

      <div className="mt-3 flex h-6 items-center justify-between gap-4">
        <p className="text-meta text-muted-foreground tabular-nums" aria-live="polite">
          {text.shown(shown.length, items.length)}
        </p>
        <span className="flex-1" />
        {done !== null && <p className="text-meta text-muted-foreground tabular-nums">{text.progress(done, items.length)}</p>}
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

      {shown.length ? (
        <ol className="mt-2 border-t border-border">
          {shown.map((item) => (
            <Row key={item.slug} locale={locale} item={item} status={statusOf(item.slug)} topic={topicName.get(item.topic) ?? item.topic} />
          ))}
        </ol>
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

const Row = memo(function Row({ locale, item, status, topic }: { locale: Locale; item: PracticeSummary; status: ExerciseStatus | undefined; topic: string }) {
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
            <span>{topic}</span>
            {item.lab && <span>{text.lab}</span>}
            {item.access === "pro" && (
              <span className="inline-flex items-center gap-1">
                <LockKeyhole className="size-3" aria-hidden="true" />
                {text.pro}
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

function StatusIcon({ status, label }: { status: ExerciseStatus | undefined; label: string | undefined }) {
  const icon = status === "done" ? <Check className="size-4 text-success" strokeWidth={3} /> : status === "attempted" ? <CircleDot className="size-4 text-primary" /> : <Circle className="size-4 text-border-strong" />;
  return (
    <span className="flex h-6 items-center" title={label}>
      <span aria-hidden="true">{icon}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

function FilterSelect({ label, value, allLabel, items, onValueChange, disabled }: { label: string; value: string; allLabel: string; items: { value: string; label: string }[]; onValueChange: (value: string) => void; disabled?: boolean }) {
  return (
    <Select value={value || ALL} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue>{items.find((item) => item.value === value)?.label ?? allLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
