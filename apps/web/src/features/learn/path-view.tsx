"use client";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { EntryChooser } from "./entry-chooser";
import { pathProgress } from "./path";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type LessonInfo, type StageInfo } from "./types";
import "@/features/roadmap/roadmap.css";
import "./learn.css";

type Text = ReturnType<typeof learnStrings>["path"];

// Lộ trình học từ số 0 (/roadmap/). Đầu trang: bài nên học tiếp (một nút) và ba lối vào cho người chưa biết mình nên bắt đầu ở đâu.
// Dưới là sáu chặng; chặng đang học mở sẵn, hay mở theo #id. Tiến độ đọc từ kho trên máy sau hydrate, nên trang tĩnh giống nhau cho mọi người.
// legacyIds: #chặng của lộ trình ôn phỏng vấn cũ (tới 27/12/2026 cũng ở /roadmap/), gặp thì đưa sang trang mới của nó.
export function PathView({ locale, stages, legacyIds }: { locale: Locale; stages: StageInfo[]; legacyIds: string[] }) {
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

  const target = stages.some((stage) => stage.id === hash) ? hash : (progress.next?.stage.id ?? stages[0].id);
  const isOpen = (id: string) => toggled[id] ?? id === target;
  const open = (id: string, value: boolean) => setToggled((prev) => ({ ...prev, [id]: value }));

  return (
    <StagePage>
      <PageStage labelledBy="path-title" aside={<NextLesson locale={locale} text={text} progress={progress} />} below={<EntryChooser locale={locale} stages={stages} headingLevel="h2" onChoose={(id) => open(id, true)} />}>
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
        <ol aria-label={text.path} className="grid gap-3">
          {stages.map((stage) => (
            <StageItem key={stage.id} locale={locale} text={text} stage={stage} tally={progress.byStage[stage.id]} isCurrent={progress.done > 0 && progress.next?.stage.id === stage.id} isOpen={isOpen(stage.id)} onToggle={() => open(stage.id, !isOpen(stage.id))} lessons={lessons} nextSlug={progress.next?.lesson.slug} />
          ))}
        </ol>
        <section className="mt-10 flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-card sm:flex-row sm:items-center sm:gap-8 sm:p-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-subhead text-foreground">{text.advancedTitle}</h2>
            <p className="mt-1 max-w-[62ch] text-ui text-muted-foreground">{text.advancedBody}</p>
          </div>
          <Button asChild variant="outline" size="lg" className="self-start sm:self-center">
            <Link href={localePath(locale, INTERVIEW_ROADMAP_PATH)}>{text.advancedAction}</Link>
          </Button>
        </section>
      </StageBody>
    </StagePage>
  );
}

// Bài nên học tiếp: khối lớn nhất của trang, một nút. Chưa học bài nào thì là bài đầu tiên; học hết thì sang ôn phỏng vấn.
function NextLesson({ locale, text, progress }: { locale: Locale; text: Text; progress: ReturnType<typeof pathProgress> }) {
  const next = progress.next;
  const look = stageLook(next?.stage.id ?? "phong-van");
  return (
    <section className="rm-next" data-nb-book={look.cover} style={techStyle(look.art)}>
      <p className="mb-1 text-ui font-semibold">{next ? (progress.done > 0 ? text.nextTitle : text.firstTitle) : text.allDone}</p>
      <p className="rm-next-title">{next ? next.lesson.title : text.allDoneBody}</p>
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
      <Link href={localePath(locale, next ? lessonPath(next.lesson.slug) : "/interview/")} className="ps-action press">
        {next ? text.start : text.allDoneAction}
      </Link>
    </section>
  );
}

type StageProps = { locale: Locale; text: Text; stage: StageInfo; tally: { done: number; total: number }; isCurrent: boolean; isOpen: boolean; onToggle: () => void; lessons?: Record<string, number>; nextSlug?: string };

function StageItem({ locale, text, stage, tally, isCurrent, isOpen, onToggle, lessons, nextSlug }: StageProps) {
  const look = stageLook(stage.id);
  const panelId = `${stage.id}-lessons`;
  const isEmpty = stage.lessons.length === 0;
  return (
    <li id={stage.id} className="rm-stage" data-nb-book={look.cover} style={techStyle(look.art)}>
      <h2>
        <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="rm-band">
          <span className="rm-band-number">
            <span className="sr-only">{text.stage(stage.number)}: </span>
            <span aria-hidden="true">{stage.number}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="rm-band-title block">{stage.title}</span>
            <span className="rm-band-meta">
              {isEmpty ? (
                <span>{text.writing}</span>
              ) : (
                <>
                  <span>{tally.done > 0 ? text.done(tally.done, tally.total) : text.lessons(tally.total)}</span>
                  <span>{text.hours(stage.hours)}</span>
                  {isCurrent && <strong className="font-semibold">{text.current}</strong>}
                </>
              )}
            </span>
          </span>
          <TopicArt art={look.art} className="rm-band-art" />
          <ChevronDown className={cn("size-6 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
          <span className="rm-band-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${tally.total ? tally.done / tally.total : 0})` }} />
          </span>
        </button>
      </h2>
      <div id={panelId} hidden={!isOpen} className="pb-6">
        <p className="max-w-[68ch] pt-5 text-lead text-foreground">
          <strong className="font-semibold">{text.outcome}:</strong> {lowerFirst(stage.outcome)}.
        </p>
        <p className="mt-1 max-w-[68ch] pb-5 text-ui text-muted-foreground">{isEmpty ? text.writingBody : stage.why}</p>
        {!isEmpty && (
          <ol className="path-lessons">
            {stage.lessons.map((lesson, index) => (
              <LessonRow key={lesson.slug} locale={locale} text={text} lesson={lesson} number={index + 1} isDone={lessons?.[lesson.slug] !== undefined} isNext={lesson.slug === nextSlug} />
            ))}
          </ol>
        )}
      </div>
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

const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}
const readHash = () => decodeURIComponent(location.hash.slice(1));
