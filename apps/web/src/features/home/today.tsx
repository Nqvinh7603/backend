"use client";

import { ArrowRight } from "lucide-react";
import { MemberLink } from "@/features/access/member-link";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReactNode } from "react";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc } from "@/features/posts/cover-src";
import { isDue } from "@/features/progress/leitner";
import { isQuestionCardId } from "@/features/progress/question-ids";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { todayStrings } from "./strings";

export type TodayLab = { slug: string; title: string; steps: string[] };

// Hôm nay: ba việc, mỗi việc một dòng kẻ — đọc tiếp bài dở, câu hỏi đến hạn ôn, bước kế tiếp của bài tập.
// Mọi số đọc từ kho tiến độ trên máy (đăng nhập thì đã gộp với tài khoản); lần vẽ đầu trên server là bản rỗng.
export function TodayBoard({ locale, postTitles, labs, questionTotal }: { locale: Locale; postTitles: Record<string, string>; labs: TodayLab[]; questionTotal: number }) {
  const text = todayStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();

  const reading = isHydrated
    ? Object.entries(store.reading)
        .filter(([slug, item]) => postTitles[slug] && item.percent < 100)
        .sort((a, b) => b[1].at - a[1].at)[0]
    : undefined;

  const schedules = Object.entries(store.cards ?? {}).filter(([id]) => isQuestionCardId(id));
  const due = isHydrated ? schedules.filter(([, schedule]) => isDue(schedule, now)).length : 0;
  const unseen = Math.max(0, questionTotal - (isHydrated ? schedules.length : 0));

  const lab = labs.find((item) => (store.labs?.[item.slug]?.length ?? 0) < item.steps.length);
  const labDone = new Set(lab ? (store.labs?.[lab.slug] ?? []) : []);
  const stepIndex = lab ? lab.steps.findIndex((_, index) => !labDone.has(index)) : -1;

  return (
    <ol className="mt-8 border-t border-border">
      <Row
        title={text.reading}
        href={reading ? localePath(locale, `/posts/${reading[0]}/`) : localePath(locale, "/roadmap/")}
        action={reading ? text.reading : text.readingStart}
        className="min-h-14"
      >
        {!isHydrated ? (
          <Skeleton className="my-[3px] h-4 w-2/3 max-w-sm" />
        ) : reading ? (
          <span className="flex items-center gap-4">
            <PostCover src={postCoverSrc(locale, reading[0])} className="w-24 shrink-0 border border-border max-sm:hidden" />
            <span className="min-w-0">
              <span className="line-clamp-2 text-item text-foreground">{postTitles[reading[0]]}</span>
              <span className="mt-2 flex items-center gap-3">
                <span className="h-1 w-32 bg-border" aria-hidden="true">
                  <span className="bar-grow block h-full bg-primary" style={{ width: `${Math.round(reading[1].percent)}%` }} />
                </span>
                <span className="text-meta text-muted-foreground tabular-nums">{text.percent(Math.round(reading[1].percent))}</span>
              </span>
            </span>
          </span>
        ) : (
          <span className="block text-desc text-muted-foreground">{text.readingEmpty}</span>
        )}
      </Row>
      <Row title={text.review} href={localePath(locale, "/interview/review/")} action={text.reviewAction} className="min-h-13">
        {isHydrated ? (
          <>
            <span className="block text-item text-foreground tabular-nums">{text.due(due)}</span>
            <span className="mt-1 block text-desc text-muted-foreground tabular-nums">{text.unseen(unseen)}</span>
          </>
        ) : (
          <>
            <Skeleton className="my-1 h-4 w-32" />
            <Skeleton className="mt-2 mb-1 h-3.5 w-44" />
          </>
        )}
      </Row>
      <Row title={text.lab} href={lab ? localePath(locale, `/project/${lab.slug}/`) : localePath(locale, "/project/")} action={text.labAction} className="min-h-19">
        {lab && isHydrated ? (
          <>
            <span className="line-clamp-1 text-item text-foreground">{lab.title}</span>
            <span className="mt-1 line-clamp-2 text-desc text-muted-foreground">
              <span className="tabular-nums">{text.labStep(stepIndex + 1, lab.steps.length)}</span>: {lab.steps[stepIndex]}
            </span>
          </>
        ) : (
          isHydrated ? <span className="block text-desc text-muted-foreground">{text.labDone}</span> : <Skeleton className="my-[3px] h-4 w-1/2 max-w-xs" />
        )}
      </Row>
    </ol>
  );
}

// className: chiều cao tối thiểu của phần nội dung, bằng lúc đã có số liệu, để khung chờ và nội dung thật cao như nhau.
function Row({ title, href, action, className, children }: { title: string; href: string; action: string; className: string; children: ReactNode }) {
  return (
    <li className="border-b border-border">
      <MemberLink href={href} className="group grid gap-x-8 gap-y-1 py-5 transition-colors hover:bg-item-hover sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-center sm:px-3">
        <span className="text-label text-muted-foreground">{title}</span>
        <span className={cn("flex min-w-0 flex-col justify-center", className)}>{children}</span>
        <span className="mt-2 inline-flex items-center gap-1.5 text-ui font-semibold text-primary sm:mt-0">
          {action}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </MemberLink>
    </li>
  );
}
