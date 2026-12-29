"use client";

import { MemberLink } from "@/features/access/member-link";
import type { ReactNode } from "react";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { isDue } from "@/features/progress/leitner";
import { isQuestionCardId } from "@/features/progress/question-ids";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import "@/features/me/me.css";
import { todayStrings } from "./strings";

export type TodayLab = { slug: string; title: string; steps: string[] };

// Hôm nay: ba việc, mỗi việc một ô nền nhạt: đọc tiếp bài dở, câu hỏi đến hạn ôn, bước kế tiếp của bài tập. Mỗi ô chỉ có việc, một dòng phụ
// và chữ của hành động: không nhãn nhỏ phía trên, không số lớn.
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
    <section aria-labelledby="progress-next">
      <h2 id="progress-next" className="text-heading text-foreground">
        {text.next}
      </h2>
      <ol className="me-jobs">
        <Job cover="docker-devops" art="post" href={reading ? localePath(locale, `/posts/${reading[0]}/`) : localePath(locale, "/roadmap/")} action={reading ? text.reading : text.readingStart}>
          {isHydrated && <span className="me-job-main">{reading ? postTitles[reading[0]] : text.readingEmpty}</span>}
          {reading && (
            <>
              <span className="me-job-more tabular-nums">{text.percent(Math.round(reading[1].percent))}</span>
              <span className="me-job-read" aria-hidden="true">
                <span style={{ width: `${Math.round(reading[1].percent)}%` }} />
              </span>
            </>
          )}
        </Job>
        <Job cover="system-design" art="distributed" href={localePath(locale, "/interview/review/")} action={text.reviewAction}>
          {isHydrated && (
            <>
              <span className="me-job-main tabular-nums">{text.due(due)}</span>
              <span className="me-job-more tabular-nums">{text.unseen(unseen)}</span>
            </>
          )}
        </Job>
        <Job cover="java-core" art="java" href={lab ? localePath(locale, `/project/${lab.slug}/`) : localePath(locale, "/project/")} action={!lab ? text.labOpen : isHydrated && labDone.size > 0 ? text.labAction : text.labStart}>
          {isHydrated && <span className="me-job-main">{lab ? lab.title : text.labDone}</span>}
          {lab && isHydrated && (
            <span className="me-job-more tabular-nums">
              {text.labStep(stepIndex + 1, lab.steps.length)}: {lab.steps[stepIndex]}
            </span>
          )}
        </Job>
      </ol>
    </section>
  );
}

function Job({ cover, art, href, action, children }: { cover: CoverId; art: TopicArtId; href: string; action: string; children: ReactNode }) {
  return (
    <li className="grid min-w-0">
      <MemberLink href={href} data-nb-book={cover} className="me-job">
        <TopicArt art={art} className="me-job-art" />
        {children}
        <span className="me-job-go">{action}</span>
      </MemberLink>
    </li>
  );
}
