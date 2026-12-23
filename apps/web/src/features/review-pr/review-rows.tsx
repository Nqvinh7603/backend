"use client";

import { FileDiff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/features/api/client";
import { ExerciseRow, GroupHeader, ROWS } from "@/features/practice/list-ui";
import { groupItems } from "@/features/practice/progress-groups";
import { useCachedResource } from "@/lib/cached-resource";
import { localePath, type Locale } from "@/lib/i18n";
import { reviewStatus, REVIEW_DIFFICULTY } from "./review-status";
import { reviewStrings } from "./strings";
import type { ReviewListItem } from "./types";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; items: ReviewListItem[] };

// Giữ lại giữa các lần mở tab (lib/cached-resource.ts): quay lại tab là thấy ngay, tải lại ở nền.
export const REVIEW_LIST_KEY = "review-pr";
export const fetchReviewList = () => api<{ items: ReviewListItem[] }>("/review-pr");

// Tab Review PR của Bài tập (chỉ người qua cổng mới dựng component này; API tự 404 /api/review-pr cho người khác).
// Cùng dòng với bài Java (ExerciseRow): trạng thái, tên, cột thứ ba là số file của PR, cấp độ, phút; nhóm theo chủ đề
// như Luyện code, trong nhóm theo thứ tự bài (dễ → khó). Điểm tốt nhất đi sau tên như nhãn nhỏ.
export function ReviewRows({ locale }: { locale: Locale }) {
  const t = reviewStrings(locale);
  const { resource, retry } = useCachedResource(REVIEW_LIST_KEY, fetchReviewList);
  const load: Load = resource.status === "ready" ? { status: "ready", items: resource.data.items } : resource;

  if (load.status === "loading") {
    return (
      <div aria-busy="true" className="mt-4 min-h-[24rem]">
        <p className="sr-only" role="status">
          {t.loading}
        </p>
        <Skeleton className="h-10 w-full" />
        <div className={`mt-2 ${ROWS}`}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-4" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (load.status === "error") {
    return (
      <div role="alert" className="mt-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-ui text-foreground">{t.loadError}</p>
        <Button
          variant="outline"
          className="mt-3"
          onClick={retry}
        >
          {t.retryLoad}
        </Button>
      </div>
    );
  }
  if (!load.items.length) return <p className="mt-4 rounded-2xl border border-border bg-card px-5 py-4 text-ui text-muted-foreground">{t.emptyList}</p>;

  const sorted = [...load.items].sort((a, b) => a.order - b.order);
  const groups = groupItems(sorted, (item) => item.topic, (item) => reviewStatus(item) === "done");
  return (
    <div className="@container">
      <h2 className="sr-only">{t.listLabel}</h2>
      {groups.map((group) => (
        <section key={group.key} className="mt-4" aria-labelledby={`review-topic-${group.key}`}>
          <GroupHeader id={`review-topic-${group.key}`} title={t.topics[group.key] ?? group.key} tally={group} showProgress text={`${group.done}/${group.total}`} />
          <ol className={ROWS}>
            {group.items.map((item) => {
              const status = reviewStatus(item);
              return (
                <ExerciseRow
                  key={item.slug}
                  href={localePath(locale, `/review-pr/${item.slug}/`)}
                  title={item.title[locale]}
                  status={status}
                  statusLabel={t.rowStatus[status]}
                  tag={item.attempts > 0 ? t.bestScore(item.best) : undefined}
                  kind={{ label: t.files(item.files), icon: <FileDiff className="size-3.5" aria-hidden="true" /> }}
                  difficulty={REVIEW_DIFFICULTY[item.level]}
                  difficultyLabel={t.levels[item.level]}
                  minutes={t.minutes(item.minutes)}
                />
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
