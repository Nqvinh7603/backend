"use client";

import { ArrowRight, BookOpen, Check, ChevronDown, Mic } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { useCurrentUser } from "@/features/auth/current-user";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isLearned, type QuestionLevel } from "./deck";
import { stepTally, studyProgress, type NextStep, type StageTally, type StudyProgress, type StudyStage, type StudyStep } from "./study-path";
import { studyPathStrings } from "./study-path-strings";

type Text = ReturnType<typeof studyPathStrings>;
type Levels = Record<QuestionLevel, string>;
const LEVELS: QuestionLevel[] = ["junior", "mid", "senior"];
// Số bước hiện sẵn của một chặng dài.
const WINDOW = 3;

// Lộ trình ôn: trả lời "đang ở đâu, ôn gì tiếp". Trên cùng dải Tiếp tục (bước chưa học hết đầu tiên, một nút); dưới là bản đồ
// tám chặng (ô màu chặng nối bằng đường ray); rồi tám chặng xếp dọc, chỉ chặng đang ôn mở sẵn (khỏi một danh sách dài).
// Mở một chặng: lời giới thiệu, các bước (bộ câu) theo thứ tự, cuối chặng là thẻ Phỏng vấn thử chặng này.
// Tiến độ đọc từ kho trên máy (cùng kho "đã học" của trang chủ đề); lần vẽ đầu (server, trước hydrate) chưa có số nào,
// nên trang tĩnh giống nhau cho mọi người. Các bước của chặng thu gọn chỉ ẩn bằng `hidden`: link vẫn có trong HTML.
export function StudyPathView({ locale, stages, levels }: { locale: Locale; stages: StudyStage[]; levels: Levels }) {
  const text = studyPathStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const { user, isLoading } = useCurrentUser();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const mapRef = useRef<HTMLOListElement>(null);

  const isDone = (slug: string) => isHydrated && isLearned(store.cards, questionCardId(slug));
  const progress = studyProgress(stages, isDone);
  const byId = new Map(progress.stages.map((item) => [item.id, item]));
  const openId = progress.currentId ?? stages[0]?.id;
  const isOpen = (id: string) => toggled[id] ?? (id === hash || id === openId);
  const open = (id: string) => setToggled((prev) => ({ ...prev, [id]: true }));

  // Màn hẹp: bản đồ cuộn ngang, kéo trạm đang ôn vào tầm nhìn (chỉ cuộn khung bản đồ, không cuộn trang).
  useEffect(() => {
    const list = mapRef.current;
    const stop = list?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement;
    if (list && stop && list.scrollWidth > list.clientWidth) list.scrollLeft = stop.offsetLeft - 16;
  }, [progress.currentId]);

  return (
    <>
      <ContinueStrip locale={locale} text={text} progress={progress} isGuest={isHydrated && !isLoading && !user} />

      <nav aria-label={text.map} className="mt-8">
        <ol ref={mapRef} className="scrollbar-clean relative -mx-4 flex snap-x scroll-px-4 overflow-x-auto px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-4 md:overflow-visible xl:grid-cols-8">
          {stages.map((stage, index) => (
            <MapStop key={stage.id} stage={stage} number={index + 1} tally={byId.get(stage.id)!} isCurrent={stage.id === progress.currentId} isLast={index === stages.length - 1} onOpen={() => open(stage.id)} />
          ))}
        </ol>
      </nav>

      <ol className="mt-10 border-t border-border">
        {stages.map((stage, index) => (
          <StageSection
            key={stage.id}
            locale={locale}
            text={text}
            levels={levels}
            stage={stage}
            number={index + 1}
            tally={byId.get(stage.id)!}
            isOpen={isOpen(stage.id)}
            onToggle={() => setToggled((prev) => ({ ...prev, [stage.id]: !isOpen(stage.id) }))}
            isDone={isDone}
            nextKey={progress.next?.step.key}
          />
        ))}
      </ol>
    </>
  );
}

// Dải Tiếp tục: một việc, một nút. Chưa học câu nào: bước đầu của chặng 1. Học hết: sang Ôn lại.
function ContinueStrip({ locale, text, progress, isGuest }: { locale: Locale; text: Text; progress: StudyProgress; isGuest: boolean }) {
  const next: NextStep | undefined = progress.next;
  const hasStarted = progress.learned > 0;
  const href = next ? next.step.href : localePath(locale, "/interview/review/");
  const signupHref = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/roadmap/"))}`;
  return (
    <section className="mt-6 grid grid-cols-[minmax(0,1fr)] items-center gap-x-8 gap-y-4 border border-border bg-card px-5 py-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="text-label text-primary">{next ? (hasStarted ? text.continueAt(next.stageNumber) : text.startAt) : text.allDone}</p>
        {next && (
          <p className="mt-1.5 text-subhead text-balance text-foreground">
            {next.step.title}
            <span className="text-muted-foreground"> · {next.step.topicTitle}</span>
          </p>
        )}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-meta text-muted-foreground tabular-nums">
          {next && <span>{text.learnedOf(next.learned, next.step.slugs.length)}</span>}
          {hasStarted && <span>{text.learnedSummary(progress.learned, progress.total)}</span>}
          {isGuest && (
            <span>
              {text.guest}{" "}
              <a href={signupHref} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
                {text.guestAction}
              </a>
            </span>
          )}
        </p>
      </div>
      <Button asChild size="lg" className="h-12 w-full gap-3 px-6 md:w-auto">
        <MemberLink href={href}>
          {next ? (hasStarted ? text.continue : text.start) : text.reviewAll}
          <ArrowRight className="size-4" />
        </MemberLink>
      </Button>
    </section>
  );
}

// Một trạm trên bản đồ: ô vuông màu chặng mang số (xong thì dấu tích), đường ray sang trạm sau, tên, cấp độ, vạch tiến độ.
function MapStop({ stage, number, tally, isCurrent, isLast, onOpen }: { stage: StudyStage; number: number; tally: StageTally; isCurrent: boolean; isLast: boolean; onOpen: () => void }) {
  const isDone = tally.status === "done";
  return (
    <li className="relative w-40 shrink-0 snap-start md:w-auto" style={{ "--stage": stage.color } as CSSProperties}>
      {!isLast && <span className={cn("absolute top-[2.0625rem] -right-3 left-12 z-10 h-0.5", isDone ? "bg-primary" : "bg-border-strong")} aria-hidden="true" />}
      <a href={`#${stage.id}`} onClick={onOpen} aria-current={isCurrent ? "step" : undefined} className={cn("group relative flex h-full flex-col px-3 pt-4 pb-4 transition-colors hover:bg-item-hover", isCurrent && "bg-primary-light hover:bg-primary-light")}>
        <span className={cn("relative flex size-9 items-center justify-center bg-[var(--stage)] text-ui font-bold text-white tabular-nums", isCurrent && "outline-2 outline-offset-2 outline-primary")} aria-hidden="true">
          {isDone ? <Check className="size-4" strokeWidth={3} /> : number}
        </span>
        <span className="mt-3 line-clamp-2 min-h-10 text-ui font-semibold text-foreground group-hover:text-primary">{stage.title}</span>
        <LevelMeter level={stage.level} label={stage.levelLabel} className="mt-1.5" />
        <span className="mt-auto flex items-center gap-2 pt-3">
          <Bar value={tally.learned} total={tally.total} className="flex-1" />
          <span className="text-meta text-muted-foreground tabular-nums">
            {tally.learned}/{tally.total}
          </span>
        </span>
      </a>
    </li>
  );
}

type SectionProps = {
  locale: Locale;
  text: Text;
  levels: Levels;
  stage: StudyStage;
  number: number;
  tally: StageTally;
  isOpen: boolean;
  onToggle: () => void;
  isDone: (slug: string) => boolean;
  nextKey?: string;
};

// Một chặng: dòng đầu bấm để mở / thu (số câu đã học x/y); mở ra là lời giới thiệu, các bước, thẻ phỏng vấn thử.
function StageSection({ locale, text, levels, stage, number, tally, isOpen, onToggle, isDone, nextKey }: SectionProps) {
  const status = text.status[tally.status];
  const panelId = `${stage.id}-steps`;
  const hasManyTopics = new Set(stage.steps.map((step) => step.topic)).size > 1;
  // Chặng nhiều bước: chỉ hiện bước đang ôn và hai bước kế (khỏi một danh sách dài); phần còn lại sau nút "Xem cả N bước".
  // Bước bị gom chỉ ẩn bằng `hidden`, link vẫn có trong HTML.
  const [showAll, setShowAll] = useState(false);
  const focus = Math.max(0, stage.steps.findIndex((step) => step.key === nextKey || stepTally(step, isDone).learned < stepTally(step, isDone).total));
  const isCollapsible = stage.steps.length > WINDOW + 1;
  const isVisible = (index: number) => showAll || !isCollapsible || (index >= focus && index < focus + WINDOW);
  const visible = stage.steps.map((_, index) => isVisible(index));
  return (
    <li id={stage.id} className="scroll-mt-20 border-b border-border" style={{ "--stage": stage.color } as CSSProperties}>
      <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="group flex w-full cursor-pointer items-center gap-4 py-4 text-left">
        <span className="flex size-8 shrink-0 items-center justify-center bg-[var(--stage)] text-ui font-bold text-white tabular-nums" aria-hidden="true">
          {tally.status === "done" ? <Check className="size-4" strokeWidth={3} /> : number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-label text-muted-foreground tabular-nums">
            {text.stage(number)}
            {status && <span className={cn("ml-3", tally.status === "done" ? "text-signal-ok" : "text-primary")}>{status}</span>}
          </span>
          <span className="mt-0.5 block text-subhead text-foreground group-hover:text-primary">{stage.title}</span>
        </span>
        <span className="hidden shrink-0 text-meta text-muted-foreground tabular-nums sm:block">
          {text.steps(stage.steps.length)} · {text.learnedOf(tally.learned, tally.total)}
        </span>
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={panelId} hidden={!isOpen} className="pb-8">
        <p className="max-w-prose text-lead text-muted-foreground">{stage.intro}</p>
        <ol className="mt-5 border border-border bg-card">
          {stage.steps.map((step, index) => {
            const previous = stage.steps.slice(0, index).findLastIndex((_, i) => visible[i]);
            const showTopic = hasManyTopics && (previous < 0 || step.topic !== stage.steps[previous].topic);
            return <StepRow key={step.key} text={text} levels={levels} step={step} number={index + 1} showTopic={showTopic} isDone={isDone} isNext={step.key === nextKey} hidden={!visible[index]} />;
          })}
        </ol>
        {isCollapsible && (
          <button type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll} aria-controls={panelId} className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-ui font-semibold text-primary hover:underline underline-offset-4">
            {showAll ? text.showLess : text.showAll(stage.steps.length)}
            <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", showAll && "rotate-180")} aria-hidden="true" />
          </button>
        )}
        <MockCard locale={locale} text={text} stageId={stage.id} />
      </div>
    </li>
  );
}

// Một bước = một bộ câu: số bước (xong thì dấu tích), tên, một dòng mô tả, số câu theo cấp, vạch đã học; nút chính "Ôn câu hỏi"
// mở danh sách câu của bộ; "Đọc nền" là 1–3 link nhỏ tới bài viết, không phải lối chính.
function StepRow({ text, levels, step, number, showTopic, isDone, isNext, hidden }: { text: Text; levels: Levels; step: StudyStep; number: number; showTopic: boolean; isDone: (slug: string) => boolean; isNext: boolean; hidden?: boolean }) {
  const tally = stepTally(step, isDone);
  const isFinished = tally.learned === tally.total;
  return (
    <li hidden={hidden} className="border-b border-border last:border-b-0">
      {showTopic && <p className="border-b border-border bg-muted/40 px-4 py-2 text-label text-muted-foreground sm:px-5">{step.topicTitle}</p>}
      <div className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-4 sm:px-5 lg:grid-cols-[1.75rem_minmax(0,1fr)_11rem_auto] lg:items-center", isNext && "bg-primary-light")}>
        <span className={cn("flex size-7 items-center justify-center border text-meta font-semibold tabular-nums", isFinished ? "border-primary bg-primary text-primary-foreground" : "border-border-strong text-muted-foreground")}>
          {isFinished ? <Check className="size-3.5" strokeWidth={3} aria-label={text.learned} /> : number}
        </span>
        <div className="min-w-0">
          {isNext && <p className="text-label text-primary">{text.next}</p>}
          <h3 className="text-item text-foreground">{step.title}</h3>
          {step.description && <p className="mt-0.5 text-ui text-muted-foreground">{step.description}</p>}
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-meta text-muted-foreground tabular-nums">
            <span className="font-medium text-foreground">{text.questions(tally.total)}</span>
            {LEVELS.filter((level) => step.levels[level] > 0).map((level) => (
              <span key={level}>
                {levels[level]} {step.levels[level]}
              </span>
            ))}
          </p>
          {step.posts.length > 0 && (
            <details className="group/bg mt-1.5 text-meta">
              <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
                <BookOpen className="size-3.5" aria-hidden="true" />
                {text.background} ({step.posts.length})
                <ChevronDown className="size-3.5 transition-transform group-open/bg:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <ul className="mt-1 grid gap-0.5 border-l border-border pl-3">
                {step.posts.map((post) => (
                  <li key={post.href}>
                    <Link href={post.href} className="flex min-h-8 items-center text-muted-foreground hover:text-primary hover:underline underline-offset-4">
                      {post.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="col-start-2 flex items-center gap-2 lg:col-start-3">
          <Bar value={tally.learned} total={tally.total} className="w-24 lg:flex-1" />
          <span className="text-meta text-muted-foreground tabular-nums">{text.learnedOf(tally.learned, tally.total)}</span>
        </div>
        <Button asChild size="sm" variant={isNext ? "default" : "outline"} className="col-start-2 justify-self-start lg:col-start-4">
          <Link href={step.href}>
            {text.practice}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </li>
  );
}

// Cuối chặng: Phỏng vấn thử lọc sẵn chủ đề của chặng (/interview/mock/?stage=<id>); cổng Pro / lượt thử như Phỏng vấn thử.
function MockCard({ locale, text, stageId }: { locale: Locale; text: Text; stageId: string }) {
  return (
    <div className="mt-4 flex flex-col gap-4 border border-border bg-card px-4 py-4 sm:flex-row sm:items-center sm:px-5">
      <Mic className="size-5 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h3 className="text-item text-foreground">{text.mock.title}</h3>
        <p className="mt-0.5 text-ui text-muted-foreground">{text.mock.body}</p>
      </div>
      <Button asChild size="sm" variant="outline" className="self-start sm:self-center">
        <MemberLink href={`${localePath(locale, "/interview/mock/")}?stage=${stageId}`}>
          {text.mock.action}
          <ArrowRight />
        </MemberLink>
      </Button>
    </div>
  );
}

function Bar({ value, total, className }: { value: number; total: number; className?: string }) {
  return (
    <span className={cn("block h-1 bg-border", className)} aria-hidden="true">
      <span className="block h-full bg-primary" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </span>
  );
}

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

function readHash() {
  return decodeURIComponent(location.hash.slice(1));
}
