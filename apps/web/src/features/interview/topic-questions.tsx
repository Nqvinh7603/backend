"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { Segmented } from "./card-parts";
import { isLearned, type QuestionLevel } from "./deck";

// topicLabel: tên chủ đề con, chỉ có ở trang nhóm khi xem "Tất cả" (câu của nhiều chủ đề nằm chung một danh sách).
export type TopicQuestion = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; href: string; topicLabel?: string };
const FILTERS = ["all", "junior", "mid", "senior", "new"] as const;
type Filter = (typeof FILTERS)[number];
type Labels = { filter: string; all: string; fresh: string; empty: string; learned: string; levels: Record<QuestionLevel, string> };

// Danh sách câu của một chủ đề: thanh tiến độ "đã học", lọc theo cấp độ hay câu chưa học, mỗi câu một dòng kẻ có số thứ tự.
// Bộ lọc trong URL (?level=senior / ?level=new): mở câu rồi Back về đúng danh sách đã lọc.
export function TopicQuestions(props: { items: TopicQuestion[]; labels: Labels }) {
  const [params, setParams] = useUrlParams();
  const filter = readEnum<Filter>(params, "level", FILTERS, "all");
  return <TopicQuestionsView {...props} filter={filter} onFilter={(value) => setParams({ level: value }, "push", { level: "all" })} />;
}

export function TopicQuestionsView({ items, labels, filter = "all", onFilter }: { items: TopicQuestion[]; labels: Labels; filter?: Filter; onFilter?: (value: Filter) => void }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const setFilter = onFilter ?? (() => {});
  const learnedCount = isHydrated ? items.filter((item) => isLearned(store.cards, item.id)).length : 0;
  const levels = (["junior", "mid", "senior"] as const).filter((level) => items.some((item) => item.level === level));
  const visible = items
    .map((item, index) => ({ item, number: index + 1, isDone: isHydrated && isLearned(store.cards, item.id) }))
    .filter(({ item, isDone }) => filter === "all" || (filter === "new" ? !isDone : item.level === filter));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segmented
          label={labels.filter}
          value={filter}
          onChange={setFilter}
          options={[{ value: "all", label: labels.all }, ...levels.map((level) => ({ value: level, label: labels.levels[level] })), { value: "new", label: labels.fresh }]}
        />
        <div className="flex min-w-48 flex-1 items-center gap-3 sm:max-w-64" aria-label={`${labels.learned} ${learnedCount}/${items.length}`}>
          <div className="h-1 flex-1 bg-border" aria-hidden="true">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${items.length ? (learnedCount / items.length) * 100 : 0}%` }} />
          </div>
          <span className="text-meta text-muted-foreground tabular-nums">
            {labels.learned} {learnedCount}/{items.length}
          </span>
        </div>
      </div>
      <ol className="mt-4 border-t border-border">
        {visible.map(({ item, number, isDone }) => (
          <li key={item.slug} className="border-b border-border">
            <Link href={item.href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 py-4 transition-colors hover:bg-item-hover sm:px-2">
              <span className="pt-0.5 text-ui text-muted-foreground tabular-nums">{number}.</span>
              <span className="min-w-0">
                <span className="block text-item text-pretty text-foreground group-hover:text-primary">{item.title}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className={cn("inline-flex h-6 items-center border px-2 text-meta font-medium", item.level === "senior" ? "border-primary/40 text-primary" : "border-border text-foreground")}>{labels.levels[item.level]}</span>
                  {item.topicLabel && <span className="text-meta font-medium text-foreground">{item.topicLabel}</span>}
                  {item.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="text-meta text-muted-foreground">
                      #{tag}
                    </span>
                  ))}
                </span>
              </span>
              <span className="flex items-center gap-2 pt-1">
                {isDone && <Check className="size-4 text-success" aria-label={labels.learned} />}
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
        {visible.length === 0 && <li className="py-6 text-ui text-muted-foreground">{labels.empty}</li>}
      </ol>
    </div>
  );
}
