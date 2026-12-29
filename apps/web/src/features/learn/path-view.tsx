"use client";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { pathProgress } from "./path";
import { useStepDone } from "./step-done";
import { StageSign, StageTile } from "./stage-tile";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type LessonInfo, type NextStageInfo, type NextStepInfo, type StageInfo } from "./types";
import "@/features/roadmap/roadmap.css";
import "./learn.css";

type Text = ReturnType<typeof learnStrings>["path"];

// Lộ trình (/roadmap/): bảy chặng từ số 0, rồi sáu chặng lên Middle và Senior. Đầu trang: bài nên học tiếp (một nút); người chưa biết mình bắt đầu ở đâu thì nhìn ba biển trên đường.
// Từng chặng là một trạm trên đường (cùng hình với trang chủ), vạch nối tô dần theo số bài đã học. Khung hẹp: bấm chặng để mở / đóng, chặng đang học mở sẵn, hay mở theo #id.
// Khung rộng (learn.css, từ 880px): các chặng ở cột trái, cột phải luôn hiện bài của chặng đang chọn, chưa chọn thì là chặng đầu. Tiến độ đọc từ kho trên máy sau hydrate, nên trang tĩnh giống nhau cho mọi người.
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
  // Chặng hiện ở cột phải, mỗi phần một chặng.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const shownIn = (part: string, list: { id: string }[]) => picked[part] ?? list.find((stage) => stage.id === target)?.id ?? list[0].id;
  const [firstList, isWide] = useIsWide();
  const select = (part: string, id: string) => {
    setPicked((prev) => ({ ...prev, [part]: id }));
    setToggled((prev) => ({ ...prev, [id]: isWide || !isOpen(id) }));
  };
  const frame = (part: string, list: { id: string }[], id: string) => {
    const isShown = shownIn(part, list) === id;
    return { isOpen: isOpen(id), isShown, isExpanded: isWide ? isShown : isOpen(id), onToggle: () => select(part, id) };
  };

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
        <h2 className="text-title-sm font-semibold text-foreground sm:text-title">{text.firstPart}</h2>
        <p className="mt-2 mb-5 max-w-[100ch] text-lead text-pretty text-muted-foreground">{text.firstPartLead}</p>
        <ol ref={firstList} aria-label={text.firstPart} className="rp" style={{ "--rp-count": stages.length } as CSSProperties}>
          {stages.map((stage) => (
            <StageItem key={stage.id} locale={locale} text={text} stage={stage} tally={progress.byStage[stage.id]} isCurrent={progress.done > 0 && progress.next?.stage.id === stage.id} frame={frame("first", stages, stage.id)} lessons={lessons} nextSlug={progress.next?.lesson.slug} />
          ))}
        </ol>
        <h2 className="mt-14 text-title-sm font-semibold text-foreground sm:text-title">{text.nextPart}</h2>
        <p className="mt-2 mb-5 max-w-[100ch] text-lead text-pretty text-muted-foreground">{text.nextPartLead}</p>
        <ol start={nextStages[0].number} aria-label={text.nextPart} className="rp" style={{ "--rp-count": nextStages.length } as CSSProperties}>
          {nextStages.map((stage) => (
            <NextStageItem key={stage.id} locale={locale} text={text} stage={stage} frame={frame("next", nextStages, stage.id)} />
          ))}
        </ol>
        <h2 className="mt-14 text-title-sm font-semibold text-foreground sm:text-title">{text.more}</h2>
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

// Bài nên học tiếp: khối lớn nhất của trang, một nút. Chưa học bài nào thì là bài đầu tiên; học hết bảy chặng đầu thì là chặng 8.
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

type StageProps = { locale: Locale; text: Text; stage: StageInfo; tally: Tally; isCurrent: boolean; frame: Frame; lessons?: Record<string, number>; nextSlug?: string };

function StageItem({ locale, text, stage, tally, isCurrent, frame, lessons, nextSlug }: StageProps) {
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
    <StageFrame locale={locale} text={text} stage={stage} why={isEmpty ? text.writingBody : stage.why} tally={tally} meta={meta} {...frame}>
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

// Chặng 8 tới 13: bài viết và bài tập có sẵn. Đọc hết bài (hoặc bấm "Đã học") và nộp đúng bài tập thì có dấu tích.
function NextStageItem({ locale, text, stage, frame }: { locale: Locale; text: Text; stage: NextStageInfo; frame: Frame }) {
  const isDone = useStepDone();
  const total = stage.steps.length;
  const done = stage.steps.filter(isDone).length;
  const exercises = stage.steps.filter((step) => step.kind === "exercise").length;
  return (
    <StageFrame locale={locale} text={text} stage={stage} why={stage.why} tally={{ done, total }} meta={<span>{done > 0 ? text.stepsDone(done, total) : text.stepsMix(total - exercises, exercises)}</span>} {...frame}>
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
// isOpen: đang mở ở khung hẹp. isShown: đang nằm ở cột phải của khung rộng. isExpanded: cái đúng với khung hiện tại, cho trình đọc màn hình.
type Frame = { isOpen: boolean; isShown: boolean; isExpanded: boolean; onToggle: () => void };
type FrameProps = { locale: Locale; text: Text; stage: { id: string; number: number; title: string; outcome: string }; why: string; tally: Tally; meta: ReactNode; children: ReactNode } & Frame;

// Một trạm: ô logo nằm trên đường, bên phải là tên, việc làm được sau chặng, số bài; cả hàng là nút mở / đóng. Mở thì hiện vì sao học và danh sách bài.
function StageFrame({ locale, text, stage, why, tally, meta, isOpen, isShown, isExpanded, onToggle, children }: FrameProps) {
  const look = stageLook(stage.id);
  const panelId = `${stage.id}-lessons`;
  const share = tally.total ? tally.done / tally.total : 0;
  return (
    <li className="rp-stage" data-open={isOpen || undefined} data-shown={isShown || undefined} data-nb-book={look.cover} style={{ ...techStyle(look.art), "--done": share } as CSSProperties}>
      <div id={stage.id} className="rp-stop">
        <StageSign locale={locale} stageId={stage.id} />
        <h3>
          <button type="button" onClick={onToggle} aria-expanded={isExpanded} aria-controls={panelId} className="rp-head">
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
            <ChevronDown className="rp-chevron" aria-hidden="true" />
          </button>
        </h3>
      </div>
      <div id={panelId} className="rp-panel">
        <p className="rp-panel-title">
          {stage.number}. {stage.title}
        </p>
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

// Cột phải có đang hiện không: đọc biến --rp-wide mà learn.css đặt theo bề rộng khung, nên ngưỡng chỉ ghi một chỗ.
function useIsWide() {
  const ref = useRef<HTMLOListElement>(null);
  const [isWide, setIsWide] = useState(false);
  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    const observer = new ResizeObserver(() => setIsWide(getComputedStyle(list).getPropertyValue("--rp-wide").trim() === "1"));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);
  return [ref, isWide] as const;
}
