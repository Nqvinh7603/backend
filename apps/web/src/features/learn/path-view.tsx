"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { INTERVIEW_ROADMAP_PATH } from "@/features/roadmap/redirects";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { EntryLine } from "./entry-chooser";
import { pathProgress } from "./path";
import { StageSpecimen } from "./stage-specimen";
import { learnStrings } from "./strings";
import { lessonPath, PATH_HOME, type LessonInfo, type StageInfo } from "./types";
import "./learn.css";

type Text = ReturnType<typeof learnStrings>["path"];

// Lộ trình học từ số 0 (/roadmap/). Đầu trang: bài nên học tiếp (một nút) và hai lối tắt cho người đã có nền.
// Dưới là sáu chặng, mỗi chặng kèm hình thứ người học làm ra ở cuối chặng (stage-specimen.tsx); chặng đang học mở sẵn, hay mở theo #id. Tiến độ đọc từ kho trên máy sau hydrate, nên trang tĩnh giống nhau cho mọi người.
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
    <PageBody className="max-w-[80rem]">
      <PageHeader isHub title={text.title} lead={text.lead} />
      <NextLesson locale={locale} text={text} progress={progress} />
      <EntryLine locale={locale} stages={stages} onChoose={(id) => open(id, true)} className="mt-4 text-ui text-muted-foreground" />
      <ol aria-label={text.path} className="path">
        {stages.map((stage) => (
          <StageItem key={stage.id} locale={locale} text={text} stage={stage} tally={progress.byStage[stage.id]} isCurrent={progress.done > 0 && progress.next?.stage.id === stage.id} isOpen={isOpen(stage.id)} onToggle={() => open(stage.id, !isOpen(stage.id))} lessons={lessons} nextSlug={progress.next?.lesson.slug} />
        ))}
      </ol>
      <section className="mt-4 border-t border-border pt-8">
        <h2 className="text-subhead text-foreground">{text.advancedTitle}</h2>
        <p className="mt-1 max-w-[62ch] text-desc text-muted-foreground">
          {text.advancedBody}{" "}
          <Link href={localePath(locale, INTERVIEW_ROADMAP_PATH)} className="font-semibold text-primary underline-offset-4 hover:underline">
            {text.advancedAction}
          </Link>
        </p>
      </section>
    </PageBody>
  );
}

// Bài nên học tiếp: một hàng, một nút. Chưa học bài nào thì là bài đầu tiên; học hết thì sang ôn phỏng vấn.
function NextLesson({ locale, text, progress }: { locale: Locale; text: Text; progress: ReturnType<typeof pathProgress> }) {
  const next = progress.next;
  return (
    <section className="path-next">
      <div className="min-w-0 flex-1">
        <p className="text-desc text-muted-foreground">{next ? (progress.done > 0 ? text.nextTitle : text.firstTitle) : text.allDone}</p>
        <p className="text-subhead text-foreground">{next ? next.lesson.title : text.allDoneBody}</p>
        <p className="text-desc text-muted-foreground tabular-nums">
          {next && `${text.stage(next.stage.number)}, ${text.minutes(next.lesson.minutes)}. `}
          {text.done(progress.done, progress.total)}.{" "}
          <a href={`${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, PATH_HOME))}`} className="guest-only underline underline-offset-4 hover:text-foreground">
            {text.guestAction}
          </a>
        </p>
      </div>
      <Button asChild size="lg" variant="cta" className="h-12 px-5">
        <Link href={localePath(locale, next ? lessonPath(next.lesson.slug) : "/interview/")}>{next ? text.start : text.allDoneAction}</Link>
      </Button>
    </section>
  );
}

type StageProps = { locale: Locale; text: Text; stage: StageInfo; tally: { done: number; total: number }; isCurrent: boolean; isOpen: boolean; onToggle: () => void; lessons?: Record<string, number>; nextSlug?: string };

// Một chặng: số thứ tự đứng trên đường kẻ dọc nối các chặng, việc tự làm được, và hình thứ làm ra. Danh sách bài mở ra ngay dưới.
function StageItem({ locale, text, stage, tally, isCurrent, isOpen, onToggle, lessons, nextSlug }: StageProps) {
  const panelId = `${stage.id}-lessons`;
  const isEmpty = stage.lessons.length === 0;
  const isDone = tally.total > 0 && tally.done === tally.total;
  return (
    <li id={stage.id} className="path-stage" data-current={isCurrent || undefined}>
      <span className="path-number" data-done={isDone || undefined} aria-hidden="true">
        {isDone ? <Check className="size-5" strokeWidth={2.5} /> : stage.number}
      </span>
      <div className="path-stage-top">
        <div className="min-w-0">
          <h2 className="text-heading font-semibold text-balance text-foreground">
            <span className="sr-only">{text.stage(stage.number)}: </span>
            {stage.title}
          </h2>
          <p className="mt-2 max-w-[46ch] text-lead text-pretty text-foreground">{stage.outcome}.</p>
          <p className="mt-2 max-w-[56ch] text-desc text-pretty text-muted-foreground">{isEmpty ? text.writingBody : stage.why}</p>
          {!isEmpty && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="button" variant="outline" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId}>
                {isOpen ? text.close : text.open(tally.total)}
                <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
              </Button>
              <span className="text-desc text-muted-foreground tabular-nums">
                {tally.done > 0 && `${text.done(tally.done, tally.total)}, `}
                {text.hours(stage.hours)}
              </span>
            </div>
          )}
        </div>
        <StageSpecimen locale={locale} stageId={stage.id} />
      </div>
      <ol id={panelId} hidden={!isOpen} className="path-lessons">
        {stage.lessons.map((lesson, index) => (
          <LessonRow key={lesson.slug} locale={locale} text={text} lesson={lesson} number={index + 1} isDone={lessons?.[lesson.slug] !== undefined} isNext={lesson.slug === nextSlug} />
        ))}
      </ol>
    </li>
  );
}

// Cả hàng là một link: số bài (học rồi thì dấu tích), tên, mục tiêu, số phút.
function LessonRow({ locale, text, lesson, number, isDone, isNext }: { locale: Locale; text: Text; lesson: LessonInfo; number: number; isDone: boolean; isNext: boolean }) {
  return (
    <li>
      <Link href={localePath(locale, lessonPath(lesson.slug))} prefetch={false} className="path-lesson" data-next={isNext || undefined}>
        <span className="path-lesson-number">{isDone ? <Check className="size-4 text-success" strokeWidth={3} aria-label={text.learned} /> : number}</span>
        <span className="min-w-0 flex-1">
          <span className="path-lesson-title">
            {lesson.title}
            {lesson.kind === "sheet" && <span className="path-lesson-kind">{text.sheet}</span>}
          </span>
          <span className="path-lesson-goal">{lesson.goal}</span>
        </span>
        <span className="path-lesson-minutes">{text.minutes(lesson.minutes)}</span>
      </Link>
    </li>
  );
}

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}
const readHash = () => decodeURIComponent(location.hash.slice(1));
