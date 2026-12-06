"use client";

import { ArrowRight, BookOpen, Check, ChevronDown, ChevronRight, Flag } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { useCurrentUser } from "@/features/auth/current-user";
import { isLearned } from "@/features/interview/deck";
import { stepTally, stepWindow, studyProgress, type StageTally, type StudyProgress, type StudyStage, type StudyStep } from "@/features/interview/study-path";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ROADMAP_PATH } from "./redirects";
import { roadmapStrings } from "./strings";

type Text = ReturnType<typeof roadmapStrings>;
// Số bước hiện sẵn của một chặng dài.
const STEP_WINDOW = 3;

// Lộ trình (phương án A "Đường đi dọc", chủ dự án duyệt 06/12/2026): trả lời "đang ở đâu, ôn gì tiếp". Trên cùng thẻ Tiếp
// tục (bước chưa học hết đầu tiên, một nút); dưới là tám chặng nối nhau bằng một đường dọc. Chặng đang ôn mở sẵn ngay trên
// đường: lời giới thiệu, bước đang ôn và hai bước kế, cuối chặng thẻ Kiểm tra cuối chặng. Chặng khác thu còn một dòng tiến độ
// với nút "Mở chặng" (hay mở theo #id). Tiến độ đọc từ kho trên máy (cùng kho "đã học" của trang chủ đề); lần vẽ đầu (server,
// trước hydrate) chưa có số nào, nên trang tĩnh giống nhau cho mọi người. Phần thu gọn chỉ ẩn bằng `hidden`: link vẫn có trong HTML.
export function RoadmapView({ locale, stages }: { locale: Locale; stages: StudyStage[] }) {
  const text = roadmapStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const { user, isLoading } = useCurrentUser();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const isDone = (slug: string) => isHydrated && isLearned(store.cards, questionCardId(slug));
  const progress = studyProgress(stages, isDone);
  const byId = new Map(progress.stages.map((item) => [item.id, item]));
  const openId = progress.currentId ?? stages[0]?.id;
  const isOpen = (id: string) => toggled[id] ?? (id === hash || id === openId);

  return (
    <>
      <ContinueCard locale={locale} text={text} stages={stages} progress={progress} isGuest={isHydrated && !isLoading && !user} />
      <ol aria-label={text.path} className="mt-8">
        {stages.map((stage, index) => (
          <StageItem
            key={stage.id}
            locale={locale}
            text={text}
            stage={stage}
            number={index + 1}
            tally={byId.get(stage.id)!}
            isCurrent={stage.id === progress.currentId}
            isLast={index === stages.length - 1}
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

// Thẻ Tiếp tục: một việc, một nút. Chưa học câu nào: bước đầu của chặng 1. Học hết: sang Ôn lại.
function ContinueCard({ locale, text, stages, progress, isGuest }: { locale: Locale; text: Text; stages: StudyStage[]; progress: StudyProgress; isGuest: boolean }) {
  const next = progress.next;
  const hasStarted = progress.learned > 0;
  const stageTitle = next ? (stages.find((stage) => stage.id === next.stageId)?.title ?? "") : "";
  const href = next ? next.step.href : localePath(locale, "/interview/review/");
  const signupHref = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, ROADMAP_PATH))}`;
  return (
    <section className="mt-6 flex flex-col gap-4 border border-border bg-card p-5 md:flex-row md:items-center md:gap-8">
      <div className="min-w-0 flex-1">
        <p className="text-label text-primary">{next ? (hasStarted ? text.continueAt(next.stageNumber, stageTitle) : text.startAt(stageTitle)) : text.allDone}</p>
        {next && <p className="mt-1 text-subhead text-balance text-foreground">{next.step.title}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-meta text-muted-foreground tabular-nums">
          {next && <span>{text.learnedOf(next.learned, next.step.slugs.length)}</span>}
          {next && hasStarted && <span aria-hidden="true">·</span>}
          {hasStarted && <span>{text.learnedSummary(progress.learned, progress.total)}</span>}
        </p>
        {isGuest && (
          <p className="mt-2 text-meta text-muted-foreground">
            {text.guest}{" "}
            <a href={signupHref} className="font-medium text-foreground underline underline-offset-4 hover:text-primary">
              {text.guestAction}
            </a>
          </p>
        )}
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

type StageProps = {
  locale: Locale;
  text: Text;
  stage: StudyStage;
  number: number;
  tally: StageTally;
  isCurrent: boolean;
  isLast: boolean;
  isOpen: boolean;
  onToggle: () => void;
  isDone: (slug: string) => boolean;
  nextKey?: string;
};

// Một trạm trên đường dọc: ô màu chặng mang số (xong thì dấu tích), đường nối xuống trạm sau. Bên phải: tên + một dòng
// (cấp · số bước · câu đã học). Thu gọn: vạch tiến độ và "Mở chặng". Mở: lời giới thiệu, các bước, Kiểm tra cuối chặng.
function StageItem({ locale, text, stage, number, tally, isCurrent, isLast, isOpen, onToggle, isDone, nextKey }: StageProps) {
  const panelId = `${stage.id}-steps`;
  const isFinished = tally.status === "done";
  return (
    <li id={stage.id} className="relative flex scroll-mt-20 gap-4 pb-6" style={{ "--stage": stage.color } as CSSProperties}>
      <div className="flex flex-col items-center" aria-hidden="true">
        <span className="flex size-9 shrink-0 items-center justify-center bg-[var(--stage)] text-ui font-bold text-white tabular-nums">{isFinished ? <Check className="size-4" strokeWidth={3} /> : number}</span>
        {!isLast && <span className={cn("mt-1 w-0.5 flex-1", isFinished ? "bg-primary" : "bg-border-strong")} />}
      </div>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h2 className="text-subhead text-foreground">
            <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="cursor-pointer text-left hover:text-primary">
              <span className="sr-only">{text.stage(number)}: </span>
              {stage.title}
            </button>
          </h2>
          <span className="text-meta text-muted-foreground tabular-nums">
            {stage.levelLabel} · {text.steps(stage.steps.length)} · {text.learnedOf(tally.learned, tally.total)}
          </span>
          {isCurrent ? <span className="text-label text-primary">{text.status.doing}</span> : isFinished && <span className="text-label text-signal-ok">{text.status.done}</span>}
        </div>
        {!isOpen && (
          <div className="mt-2 flex items-center gap-3">
            <Bar value={tally.learned} total={tally.total} className="w-32 sm:w-40" />
            <button type="button" onClick={onToggle} aria-expanded={false} aria-controls={panelId} className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {text.openStage}
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
        <StagePanel id={panelId} locale={locale} text={text} stage={stage} hidden={!isOpen} isDone={isDone} nextKey={nextKey} />
      </div>
    </li>
  );
}

function StagePanel({ id, locale, text, stage, hidden, isDone, nextKey }: { id: string; locale: Locale; text: Text; stage: StudyStage; hidden: boolean; isDone: (slug: string) => boolean; nextKey?: string }) {
  // Chặng nhiều bước: chỉ hiện bước đang ôn và hai bước kế (khỏi một danh sách dài); phần còn lại sau nút "Xem cả N bước".
  const [showAll, setShowAll] = useState(false);
  const focus = Math.max(0, stage.steps.findIndex((step) => step.key === nextKey || stepTally(step, isDone).learned < step.slugs.length));
  const visible = stepWindow(stage.steps.length, focus, showAll, STEP_WINDOW);
  const isCollapsible = stage.steps.length > STEP_WINDOW + 1;
  return (
    <div id={id} hidden={hidden}>
      <p className="mt-2 max-w-prose text-ui text-muted-foreground">{stage.intro}</p>
      <ol className="mt-4 border border-border bg-card">
        {stage.steps.map((step, index) => (
          <StepRow key={step.key} text={text} step={step} number={index + 1} isDone={isDone} isNext={step.key === nextKey} hidden={!visible[index]} />
        ))}
      </ol>
      {isCollapsible && (
        <button type="button" onClick={() => setShowAll((value) => !value)} aria-expanded={showAll} aria-controls={id} className="mt-2 inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          {showAll ? text.showLess : text.showAll(stage.steps.length)}
          <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", showAll && "rotate-180")} aria-hidden="true" />
        </button>
      )}
      <StageCheck locale={locale} text={text} stageId={stage.id} />
    </div>
  );
}

// Một bước = một bộ câu: số bước (xong thì dấu tích), tên, một dòng mô tả, số câu + vạch đã học; nút "Ôn" mở danh sách câu
// của bộ (nút chính ở bước tiếp theo). "Đọc nền" là 1–3 link nhỏ tới bài viết, không phải lối chính.
function StepRow({ text, step, number, isDone, isNext, hidden }: { text: Text; step: StudyStep; number: number; isDone: (slug: string) => boolean; isNext: boolean; hidden?: boolean }) {
  const tally = stepTally(step, isDone);
  const isFinished = tally.learned === tally.total;
  return (
    <li hidden={hidden} className={cn("grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-border px-4 py-4 last:border-b-0 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto] sm:items-center", isNext && "bg-primary-light")}>
      <span className={cn("flex size-7 items-center justify-center self-start border text-meta font-semibold tabular-nums", isFinished ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card text-muted-foreground")}>
        {isFinished ? <Check className="size-3.5" strokeWidth={3} aria-label={text.learned} /> : number}
      </span>
      <div className="min-w-0">
        {isNext && <p className="text-label text-primary">{text.next}</p>}
        <h3 className="text-item text-foreground">{step.title}</h3>
        {step.description && <p className="text-ui text-muted-foreground">{step.description}</p>}
        <p className="mt-1 flex items-center gap-3 text-meta text-muted-foreground tabular-nums">
          <span>{text.questions(tally.total)}</span>
          <Bar value={tally.learned} total={tally.total} className="w-20" />
          <span>
            {tally.learned}/{tally.total}
          </span>
        </p>
        {step.posts.length > 0 && (
          <details className="group/bg mt-1 text-meta">
            <summary className="inline-flex min-h-7 cursor-pointer list-none items-center gap-1 text-muted-foreground hover:text-primary [&::-webkit-details-marker]:hidden">
              <BookOpen className="size-3.5" aria-hidden="true" />
              {text.background} ({step.posts.length})
              <ChevronDown className="size-3.5 transition-transform group-open/bg:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <ul className="mt-1 grid gap-0.5 border-l border-border pl-3">
              {step.posts.map((post) => (
                <li key={post.href}>
                  <Link href={post.href} className="flex min-h-7 items-center text-muted-foreground underline-offset-4 hover:text-primary hover:underline">
                    {post.title}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <Button asChild size="sm" variant={isNext ? "default" : "outline"} className="col-start-2 justify-self-start sm:col-start-3">
        <Link href={step.href}>
          {text.practice}
          <ArrowRight />
        </Link>
      </Button>
    </li>
  );
}

// Cuối chặng: 5 câu ngẫu nhiên của chặng (Phỏng vấn thử lọc sẵn chủ đề, /interview/mock/?stage=<id>; cổng Pro như Phỏng vấn thử).
function StageCheck({ locale, text, stageId }: { locale: Locale; text: Text; stageId: string }) {
  return (
    <div className="mt-3 flex flex-col gap-3 border border-dashed border-border-strong bg-card px-4 py-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-4 sm:items-center">
        <Flag className="mt-0.5 size-4 shrink-0 text-foreground sm:mt-0" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-item text-foreground">{text.check.title}</h3>
          <p className="text-ui text-muted-foreground">{text.check.body}</p>
        </div>
      </div>
      <Button asChild size="sm" variant="outline" className="self-start max-sm:ml-8 sm:self-center">
        <MemberLink href={`${localePath(locale, "/interview/mock/")}?stage=${stageId}`}>{text.check.action}</MemberLink>
      </Button>
    </div>
  );
}

function Bar({ value, total, className }: { value: number; total: number; className?: string }) {
  return (
    <span className={cn("block h-1 shrink-0 bg-border", className)} aria-hidden="true">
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
