"use client";

import { ArrowRight } from "lucide-react";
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

// Hôm nay: ba việc, mỗi việc một ô đặc màu: đọc tiếp bài dở, câu hỏi đến hạn ôn, bước kế tiếp của bài tập.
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
    <ol className="me-jobs">
      <Job cover="docker-devops" art="post" name={text.reading} href={reading ? localePath(locale, `/posts/${reading[0]}/`) : localePath(locale, "/roadmap/")} action={reading ? text.reading : text.readingStart}>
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
      <Job cover="system-design" art="distributed" name={text.review} href={localePath(locale, "/interview/review/")} action={text.reviewAction}>
        {isHydrated && (
          <>
            <span className="me-job-number" aria-hidden="true">
              {due}
            </span>
            <span className="sr-only">{text.due(due)}</span>
            <span className="me-job-more tabular-nums">{text.unseen(unseen)}</span>
          </>
        )}
      </Job>
      <Job cover="java-core" art="java" name={text.lab} href={lab ? localePath(locale, `/project/${lab.slug}/`) : localePath(locale, "/project/")} action={text.labAction}>
        {isHydrated && <span className="me-job-main">{lab ? lab.title : text.labDone}</span>}
        {lab && isHydrated && (
          <span className="me-job-more tabular-nums">
            {text.labStep(stepIndex + 1, lab.steps.length)}: {lab.steps[stepIndex]}
          </span>
        )}
      </Job>
    </ol>
  );
}

function Job({ cover, art, name, href, action, children }: { cover: CoverId; art: TopicArtId; name: string; href: string; action: string; children: ReactNode }) {
  return (
    <li className="grid min-w-0">
      <MemberLink href={href} data-nb-book={cover} className="me-job">
        <TopicArt art={art} className="me-job-art" />
        <span className="me-job-name">{name}</span>
        {children}
        <span className="me-job-go">
          {action}
          <ArrowRight className="size-4" aria-hidden="true" />
        </span>
      </MemberLink>
    </li>
  );
}
