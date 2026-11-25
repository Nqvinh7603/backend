"use client";

import { ArrowRight } from "lucide-react";
import { MemberLink } from "@/features/access/member-link";
import type { ReactNode } from "react";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc } from "@/features/posts/cover-src";
import { isQuestionCardId } from "@/features/progress/question-ids";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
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
  const due = isHydrated ? schedules.filter(([, schedule]) => schedule.due <= now).length : 0;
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
      >
        {reading ? (
          <span className="flex items-center gap-4">
            <PostCover src={postCoverSrc(locale, reading[0])} className="w-24 shrink-0 border border-border max-sm:hidden" />
            <span className="min-w-0">
              <span className="block text-[16px] leading-6 font-medium text-foreground">{postTitles[reading[0]]}</span>
              <span className="mt-2 flex items-center gap-3">
                <span className="h-1 w-32 bg-border" aria-hidden="true">
                  <span className="block h-full bg-primary" style={{ width: `${Math.round(reading[1].percent)}%` }} />
                </span>
                <span className="text-[13px] text-muted-foreground tabular-nums">{text.percent(Math.round(reading[1].percent))}</span>
              </span>
            </span>
          </span>
        ) : (
          <span className="block text-[15px] leading-6 text-muted-foreground">{text.readingEmpty}</span>
        )}
      </Row>
      <Row title={text.review} href={localePath(locale, "/interview/review/")} action={text.reviewAction}>
        <span className="block text-[16px] leading-6 font-medium text-foreground tabular-nums">{isHydrated ? text.due(due) : "–"}</span>
        <span className="mt-0.5 block text-[14px] text-muted-foreground tabular-nums">{text.unseen(unseen)}</span>
      </Row>
      <Row title={text.lab} href={lab ? localePath(locale, `/project/${lab.slug}/`) : localePath(locale, "/project/")} action={text.labAction}>
        {lab && isHydrated ? (
          <>
            <span className="block text-[16px] leading-6 font-medium text-foreground">{lab.title}</span>
            <span className="mt-0.5 line-clamp-2 block text-[14px] leading-[22px] text-muted-foreground">
              <span className="tabular-nums">{text.labStep(stepIndex + 1, lab.steps.length)}</span>: {lab.steps[stepIndex]}
            </span>
          </>
        ) : (
          <span className="block text-[15px] leading-6 text-muted-foreground">{isHydrated ? text.labDone : "–"}</span>
        )}
      </Row>
    </ol>
  );
}

function Row({ title, href, action, children }: { title: string; href: string; action: string; children: ReactNode }) {
  return (
    <li className="border-b border-border">
      <MemberLink href={href} className="group grid gap-x-8 gap-y-1 py-5 transition-colors hover:bg-item-hover sm:grid-cols-[11rem_minmax(0,1fr)_auto] sm:items-center sm:px-3">
        <span className="text-[14px] font-semibold text-muted-foreground">{title}</span>
        <span className="min-w-0">{children}</span>
        <span className="mt-2 inline-flex items-center gap-1.5 text-[15px] font-medium text-primary sm:mt-0">
          {action}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </MemberLink>
    </li>
  );
}
