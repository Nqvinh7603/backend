"use client";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { pathProgress } from "./path";
import { StageSign, StageTile } from "./stage-tile";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type LessonInfo, type NextStageInfo, type NextStepInfo, type StageInfo } from "./types";
import "@/features/roadmap/roadmap.css";
import "./learn.css";

type Text = ReturnType<typeof learnStrings>["path"];

// Lộ trình (/roadmap/): sáu chặng từ số 0, rồi sáu chặng lên Middle và Senior. Đầu trang: bài nên học tiếp (một nút); người chưa biết mình bắt đầu ở đâu thì nhìn ba biển trên đường.
// Từng chặng là một trạm trên đường (cùng hình với trang chủ), vạch nối tô dần theo số bài đã học. Chặng đang học mở sẵn, hay mở theo #id. Tiến độ đọc từ kho trên máy sau hydrate, nên trang tĩnh giống nhau cho mọi người.
// legacyIds: #chặng của lộ trình ôn phỏng vấn cũ (tới 27/12/2026 cũng ở /roadmap/), gặp thì đưa sang trang mới của nó.
export function PathView({ locale, stages, nextStages, legacyIds }: { locale: Locale; stages: StageInfo[]; nextStages: NextStageInfo[]; legacyIds: string[] }) {
  const text = learnStrings(locale).path;
  const store = useProgress();
  const lessons = useHydrated() ? store.lessons : undefined;
  const progress = pathProgress(stages, lessons);
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const router = useRouter();
  useEffect(() => {
    if (legacyIds.includes(hash)) router.replace(localePath(locale, `${INTERVIEW_ROADMAP_PATH}#${hash}`));
  }, [hash, legacyIds, locale, router]);

  const isStage = [...stages, ...nextStages].some((stage) => stage.id === hash);
  // Chưa học bài nào thì mọi chặng đều gập, để thấy cả con đường trong một màn hình; bài đầu tiên đã có nút ở đầu trang.
  const target = isStage ? hash : progress.done > 0 ? (progress.next?.stage.id ?? nextStages[0].id) : undefined;
  const isOpen = (id: string) => toggled[id] ?? id === target;
  const open = (id: string, value: boolean) => setToggled((prev) => ({ ...prev, [id]: value }));

  return (
    <StagePage>
      <PageStage labelledBy="path-title" aside={<NextLesson locale={locale} text={text} progress={progress} after={nextStages[0]} />}>
        <StageTitle id="path-title" title={text.title} lead={text.lead} />
        <p className="mt-6 text-item text-foreground tabular-nums">{text.done(progress.done, progress.total)}</p>
        <p className="guest-only mt-1 max-w-[36rem] text-ui text-muted-foreground">
          {text.guest}{" "}
          <a href={`${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, PATH_HOME))}`} className="font-semibold text-foreground underline underline-offset-4">
            {text.guestAction}
          </a>
        </p>
      </PageStage>
      <StageBody>
        <h2 className="text-title font-semibold text-balance text-foreground">{text.firstPart}</h2>
        <p className="mt-2 mb-5 max-w-[68ch] text-lead text-pretty text-muted-foreground">{text.firstPartLead}</p>
        <ol aria-label={text.firstPart} className="rp">
          {stages.map((stage) => (
            <StageItem key={stage.id} locale={locale} text={text} stage={stage} tally={progress.byStage[stage.id]} isCurrent={progress.done > 0 && progress.next?.stage.id === stage.id} isOpen={isOpen(stage.id)} onToggle={() => open(stage.id, !isOpen(stage.id))} lessons={lessons} nextSlug={progress.next?.lesson.slug} />
          ))}
        </ol>
        <h2 className="mt-14 text-title font-semibold text-balance text-foreground">{text.nextPart}</h2>
        <p className="mt-2 mb-5 max-w-[68ch] text-lead text-pretty text-muted-foreground">{text.nextPartLead}</p>
        <ol start={nextStages[0].number} aria-label={text.nextPart} className="rp">
          {nextStages.map((stage) => (
            <NextStageItem key={stage.id} locale={locale} text={text} stage={stage} isOpen={isOpen(stage.id)} onToggle={() => open(stage.id, !isOpen(stage.id))} />
          ))}
        </ol>
        <h2 className="mt-14 text-title font-semibold text-balance text-foreground">{text.more}</h2>
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {[
            { href: "/practice/", ...text.moreLinks.practice },
            { href: "/courses/ewallet/", ...text.moreLinks.course },
            { href: INTERVIEW_ROADMAP_PATH, ...text.moreLinks.interview },
          ].map((item) => (
            <li key={item.href}>
              <Link href={localePath(locale, item.href)} prefetch={false} className="group flex items-center gap-4 py-4 outline-offset-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-item text-foreground group-hover:text-primary">{item.title}</span>
                  <span className="mt-0.5 block text-ui text-pretty text-muted-foreground">{item.note}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </StageBody>
    </StagePage>
  );
}

// Bài nên học tiếp: khối lớn nhất của trang, một nút. Chưa học bài nào thì là bài đầu tiên; học hết sáu chặng đầu thì là chặng 7.
function NextLesson({ locale, text, progress, after }: { locale: Locale; text: Text; progress: ReturnType<typeof pathProgress>; after: NextStageInfo }) {
  const next = progress.next;
  const look = stageLook(next?.stage.id ?? after.id);
  return (
    <section className="rm-next" data-nb-book={look.cover} style={techStyle(look.art)}>
      <p className="mb-1 text-ui font-semibold">{next ? (progress.done > 0 ? text.nextTitle : text.firstTitle) : text.allDone}</p>
      <p className="rm-next-title">{next ? next.lesson.title : `${text.stage(after.number)}: ${after.title}`}</p>
      <p className="rm-next-tally">
        {next && (
          <>
            <span>
              {text.stage(next.stage.number)}: {next.stage.title}
            </span>
            <span>{text.minutes(next.lesson.minutes)}</span>
          </>
        )}
      </p>
      <TopicArt art={look.art} className="rm-next-art" />
      <Link href={next ? localePath(locale, lessonPath(next.lesson.slug)) : after.steps[0].href} className="ps-action press">
        {next ? text.start : text.allDoneAction}
      </Link>
    </section>
  );
}

type StageProps = { locale: Locale; text: Text; stage: StageInfo; tally: Tally; isCurrent: boolean; isOpen: boolean; onToggle: () => void; lessons?: Record<string, number>; nextSlug?: string };

function StageItem({ locale, text, stage, tally, isCurrent, isOpen, onToggle, lessons, nextSlug }: StageProps) {
  const isEmpty = stage.lessons.length === 0;
  const free = stage.lessons.filter((lesson) => !lesson.isPro).length;
  const meta = isEmpty ? (
    <span>{text.writing}</span>
  ) : (
    <>
      <span>{tally.done > 0 ? text.done(tally.done, tally.total) : text.lessons(tally.total)}</span>
      <span>{text.hours(stage.hours)}</span>
      {free > 0 && <span>{free === stage.lessons.length ? text.freeAll : text.free(free)}</span>}
      {isCurrent && <strong className="font-semibold">{text.current}</strong>}
    </>
  );
  return (
    <StageFrame locale={locale} text={text} stage={stage} why={isEmpty ? text.writingBody : stage.why} tally={tally} meta={meta} isOpen={isOpen} onToggle={onToggle}>
      {!isEmpty && (
        <ol className="path-lessons">
          {stage.lessons.map((lesson, index) => (
            <LessonRow key={lesson.slug} locale={locale} text={text} lesson={lesson} number={index + 1} isDone={lessons?.[lesson.slug] !== undefined} isNext={lesson.slug === nextSlug} />
          ))}
        </ol>
      )}
    </StageFrame>
  );
}

// Chặng 7 tới 12: bài viết và bài tập có sẵn. Đọc hết bài (hoặc bấm "Đã học") và nộp đúng bài tập thì có dấu tích.
function NextStageItem({ locale, text, stage, isOpen, onToggle }: { locale: Locale; text: Text; stage: NextStageInfo; isOpen: boolean; onToggle: () => void }) {
  const store = useProgress();
  const isHydrated = useHydrated();
  const isDone = (step: NextStepInfo) =>
    isHydrated && (step.kind === "exercise" ? store.solved?.[step.slug] !== undefined : store.learned?.[step.slug] !== undefined || (store.reading[step.slug]?.percent ?? 0) >= 100);
  const total = stage.steps.length;
  const done = stage.steps.filter(isDone).length;
  const exercises = stage.steps.filter((step) => step.kind === "exercise").length;
  return (
    <StageFrame locale={locale} text={text} stage={stage} why={stage.why} tally={{ done, total }} meta={<span>{done > 0 ? text.stepsDone(done, total) : text.stepsMix(total - exercises, exercises)}</span>} isOpen={isOpen} onToggle={onToggle}>
      <ol className="path-lessons">
        {stage.steps.map((step, index) => (
          <StepRow key={step.slug} text={text} step={step} number={index + 1} isDone={isDone(step)} />
        ))}
      </ol>
      <Link href={stage.questionsHref} prefetch={false} className="mt-3 inline-flex min-h-10 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
        {text.stageQuestions}
      </Link>
    </StageFrame>
  );
}

type Tally = { done: number; total: number };
type FrameProps = { locale: Locale; text: Text; stage: { id: string; number: number; title: string; outcome: string }; why: string; tally: Tally; meta: ReactNode; isOpen: boolean; onToggle: () => void; children: ReactNode };

// Một trạm: ô logo nằm trên đường, bên phải là tên, việc làm được sau chặng, số bài; cả hàng là nút mở / đóng. Mở thì hiện vì sao học và danh sách bài.
function StageFrame({ locale, text, stage, why, tally, meta, isOpen, onToggle, children }: FrameProps) {
  const look = stageLook(stage.id);
  const panelId = `${stage.id}-lessons`;
  const share = tally.total ? tally.done / tally.total : 0;
  return (
    <li id={stage.id} className="rp-stage" data-nb-book={look.cover} style={{ ...techStyle(look.art), "--done": share } as CSSProperties}>
      <StageSign locale={locale} stageId={stage.id} />
      <h3>
        <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="rp-head">
          <StageTile art={look.art}>
            {share === 1 && (
              <span className="rp-check">
                <Check className="size-3.5" strokeWidth={3.5} aria-label={text.learned} />
              </span>
            )}
          </StageTile>
          <span className="min-w-0 flex-1">
            <span className="rp-title">
              {stage.number}. {stage.title}
            </span>
            <span className="rp-outcome">{stage.outcome}</span>
            <span className="rp-meta">{meta}</span>
          </span>
          <ChevronDown className={cn("mt-1 size-6 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
        </button>
      </h3>
      <div id={panelId} hidden={!isOpen} className="rp-panel">
        <p className="max-w-[68ch] pb-4 text-ui text-pretty text-foreground">{why}</p>
        {children}
      </div>
    </li>
  );
}

function StepRow({ text, step, number, isDone }: { text: Text; step: NextStepInfo; number: number; isDone: boolean }) {
  return (
    <li>
      <Link href={step.href} prefetch={false} className="path-lesson">
        <span className="rm-step-number" data-done={isDone || undefined}>
          {isDone ? <Check className="size-4" strokeWidth={3} aria-label={text.learned} /> : number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="path-lesson-title">
            {step.title}
            {step.kind === "exercise" && <span className="path-lesson-kind">{text.exercise}</span>}
            {step.isPro && <span className="path-lesson-kind">Pro</span>}
          </span>
          <span className="path-lesson-goal">{step.note}</span>
        </span>
        <span className="path-lesson-minutes">{text.minutes(step.minutes)}</span>
        <ArrowRight className="path-lesson-arrow" aria-hidden="true" />
      </Link>
    </li>
  );
}

// Cả hàng là một link: số bài (học rồi thì dấu tích), tên, mục tiêu, số phút.
function LessonRow({ locale, text, lesson, number, isDone, isNext }: { locale: Locale; text: Text; lesson: LessonInfo; number: number; isDone: boolean; isNext: boolean }) {
  return (
    <li>
      <Link href={localePath(locale, lessonPath(lesson.slug))} prefetch={false} className="path-lesson" data-next={isNext || undefined}>
        <span className="rm-step-number" data-done={isDone || undefined}>
          {isDone ? <Check className="size-4" strokeWidth={3} aria-label={text.learned} /> : number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="path-lesson-title">
            {lesson.title}
            {lesson.isPro && <span className="path-lesson-kind">Pro</span>}
            {lesson.kind !== "lesson" && <span className="path-lesson-kind">{lesson.kind === "project" ? text.project : text.sheet}</span>}
          </span>
          <span className="path-lesson-goal">{lesson.goal}</span>
        </span>
        <span className="path-lesson-minutes">{text.minutes(lesson.minutes)}</span>
        <ArrowRight className="path-lesson-arrow" aria-hidden="true" />
      </Link>
    </li>
  );
}

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}
const readHash = () => decodeURIComponent(location.hash.slice(1));
