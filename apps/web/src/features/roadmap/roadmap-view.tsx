"use client";

import { BookOpen, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { isLearned } from "@/features/interview/deck";
import { stepTally, stepWindow, studyProgress, type StageTally, type StudyProgress, type StudyStage, type StudyStep } from "@/features/interview/study-path";
import { questionCardId } from "@/features/progress/question-ids";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { INTERVIEW_ROADMAP_PATH } from "./redirects";
import { RouteMap } from "./route-map";
import { stageLook } from "./stage-look";
import { roadmapStrings } from "./strings";
import "./roadmap.css";

type Text = ReturnType<typeof roadmapStrings>;
// Số bước hiện sẵn của một chặng dài.
const STEP_WINDOW = 4;

// Lộ trình (dựng lại 23/12/2026): trả lời "đang ở đâu, ôn gì tiếp". Đầu trang: trạm kế tiếp là khối lớn nhất (một nút), dưới nó là
// con đường tám trạm với cờ "Bạn ở đây". Dưới nữa là tám chặng, mỗi chặng một dải màu bấm được; chặng đang ôn mở sẵn (hay mở theo #id).
// Tiến độ đọc từ kho trên máy (cùng kho "đã học" của trang chủ đề); lần vẽ đầu (server, trước hydrate) chưa có số nào, nên trang tĩnh
// giống nhau cho mọi người. Phần thu gọn chỉ ẩn bằng `hidden`: link vẫn có trong HTML.
export function RoadmapView({ locale, stages }: { locale: Locale; stages: StudyStage[] }) {
  const text = roadmapStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const isDone = (slug: string) => isHydrated && isLearned(store.cards, questionCardId(slug));
  const progress = studyProgress(stages, isDone);
  const byId = new Map(progress.stages.map((item) => [item.id, item]));
  const openId = progress.currentId ?? stages[0]?.id;
  const isOpen = (id: string) => toggled[id] ?? (id === hash || id === openId);

  const open = (id: string, value: boolean) => setToggled((prev) => ({ ...prev, [id]: value }));

  return (
    <StagePage>
      <PageStage labelledBy="roadmap-title" aside={<NextStop locale={locale} text={text} stages={stages} progress={progress} />} below={<RouteMap text={text} stages={stages} progress={progress} onOpen={(id) => open(id, true)} />}>
        <StageTitle id="roadmap-title" title={text.title} lead={text.lead} />
        <p className="rm-total">
          <span className="rm-total-number" aria-hidden="true">
            {progress.learned}
          </span>
          <span className="rm-total-text">{text.learnedSummary(progress.learned, progress.total)}</span>
        </p>
        {/* Có sẵn trong HTML tĩnh và ẩn với thành viên trước khi vẽ: trước đây hiện sau /api/me nên đẩy cả lộ trình xuống 24px. */}
        <p className="guest-only mt-2 max-w-[36rem] text-ui text-muted-foreground">
          {text.guest}{" "}
          <a href={`${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, INTERVIEW_ROADMAP_PATH))}`} className="font-semibold text-foreground underline underline-offset-4">
            {text.guestAction}
          </a>
        </p>
      </PageStage>
      <StageBody>
        <ol aria-label={text.path} className="grid gap-3">
          {stages.map((stage, index) => (
            <StageItem
              key={stage.id}
              locale={locale}
              text={text}
              stage={stage}
              number={index + 1}
              tally={byId.get(stage.id)!}
              isCurrent={stage.id === progress.currentId}
              isOpen={isOpen(stage.id)}
              onToggle={() => open(stage.id, !isOpen(stage.id))}
              isDone={isDone}
              nextKey={progress.next?.step.key}
            />
          ))}
        </ol>
      </StageBody>
    </StagePage>
  );
}

// Trạm kế tiếp: một việc, một nút, màu và hình của chặng; chặng và số câu đã học nằm ở dòng dưới tên bước. Chưa học câu nào: bước đầu của chặng 1. Học hết: sang Ôn lại.
function NextStop({ locale, text, stages, progress }: { locale: Locale; text: Text; stages: StudyStage[]; progress: StudyProgress }) {
  const next = progress.next;
  const hasStarted = progress.learned > 0;
  const stageTitle = next ? (stages.find((stage) => stage.id === next.stageId)?.title ?? "") : "";
  const look = stageLook(next?.stageId);
  return (
    <section className="rm-next" data-nb-book={look.cover} style={techStyle(look.art)}>
      <p className="rm-next-title" key={next?.step.key ?? "done"}>
        {next ? next.step.title : text.allDone}
      </p>
      <p className="rm-next-tally">
        {next && (
          <>
            <span>{text.stageOf(next.stageNumber, stageTitle)}</span>
            <span>{text.learnedOf(next.learned, next.step.slugs.length)}</span>
          </>
        )}
      </p>
      <TopicArt art={look.art} className="rm-next-art" />
      <MemberLink href={next ? next.step.href : localePath(locale, "/interview/review/")} className="ps-action press">
        {next ? (hasStarted ? text.continue : text.start) : text.reviewAll}
      </MemberLink>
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
  isOpen: boolean;
  onToggle: () => void;
  isDone: (slug: string) => boolean;
  nextKey?: string;
};

// Một chặng: dải màu (số lớn, tên, rồi cấp, số bước, câu đã học cách nhau bằng khoảng trống, hình, vạch tiến độ ở đáy) là nút mở / đóng; mở thì hiện các bước.
function StageItem({ locale, text, stage, number, tally, isCurrent, isOpen, onToggle, isDone, nextKey }: StageProps) {
  const panelId = `${stage.id}-steps`;
  const look = stageLook(stage.id);
  const status = isCurrent ? text.status.doing : tally.status === "done" ? text.status.done : "";
  return (
    <li id={stage.id} className="rm-stage" data-nb-book={look.cover} style={techStyle(look.art)}>
      <h2>
        <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="rm-band">
          <span className="rm-band-number">
            <span className="sr-only">{text.stage(number)}: </span>
            <span aria-hidden="true">{number}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="rm-band-title block">{stage.title}</span>
            <span className="rm-band-meta">
              <span>{stage.levelLabel}</span>
              <span>{text.steps(stage.steps.length)}</span>
              <span>{text.learnedOf(tally.learned, tally.total)}</span>
              {status && <strong className="font-semibold">{status}</strong>}
            </span>
          </span>
          <TopicArt art={look.art} className="rm-band-art" />
          <ChevronDown className={cn("size-6 shrink-0 transition-transform", isOpen && "rotate-180")} aria-hidden="true" />
          <span className="rm-band-bar" aria-hidden="true">
            <span style={{ transform: `scaleX(${tally.total ? tally.learned / tally.total : 0})` }} />
          </span>
        </button>
      </h2>
      <StagePanel id={panelId} locale={locale} text={text} stage={stage} hidden={!isOpen} isDone={isDone} nextKey={nextKey} />
    </li>
  );
}

function StagePanel({ id, locale, text, stage, hidden, isDone, nextKey }: { id: string; locale: Locale; text: Text; stage: StudyStage; hidden: boolean; isDone: (slug: string) => boolean; nextKey?: string }) {
  // Chặng nhiều bước: chỉ hiện bước đang ôn và hai bước kế (khỏi một danh sách dài); phần còn lại sau nút "Xem cả N bước".
  const [showAll, setShowAll] = useState(false);
  const focus = Math.max(0, stage.steps.findIndex((step) => step.key === nextKey || stepTally(step, isDone).learned < step.slugs.length));
  const visible = stepWindow(stage.steps.length, focus, showAll, STEP_WINDOW);
  const isCollapsible = stage.steps.length > STEP_WINDOW + 1;
  // Đang thu gọn: bước đang hiện lấy key theo ô (ô 1, ô 2…), bước ẩn xếp sau. Tiến độ đọc từ máy sau khi trang chạy làm cửa sổ
  // trượt (bước 1–4 thành 2–5): React đổi chữ ngay trong ô, không dời <li> sang ô khác, nên trang không xê dịch (CLS 0,051 ở 1920px).
  const steps = stage.steps.map((step, index) => ({ step, index, key: step.key }));
  const rows = showAll ? steps : [...steps.filter(({ index }) => visible[index]).map((row, slot) => ({ ...row, key: `slot-${slot}` })), ...steps.filter(({ index }) => !visible[index])];
  return (
    <div id={id} hidden={hidden} className="pb-6">
      <p className="max-w-[52rem] py-5 text-lead text-foreground">{stage.intro}</p>
      <ol className="rm-steps">
        {rows.map(({ step, index, key }) => (
          <StepRow key={key} text={text} step={step} number={index + 1} isDone={isDone} isNext={step.key === nextKey} hidden={!visible[index]} />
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
    <li hidden={hidden} data-next={isNext || undefined} className="grid grid-cols-[2rem_minmax(0,1fr)] content-start gap-x-4 gap-y-3 p-4 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:p-5">
      <span className="rm-step-number" data-done={isFinished || undefined}>
        {isFinished ? <Check className="size-4" strokeWidth={3} aria-label={text.learned} /> : number}
      </span>
      <div className="min-w-0">
        <h3 className="text-item text-foreground">{step.title}</h3>
        {step.description && <p className="text-ui text-muted-foreground">{step.description}</p>}
        <p className="mt-1 flex items-center gap-3 text-meta text-muted-foreground tabular-nums">
          <span>{text.questions(tally.total)}</span>
          <span className="rm-step-bar" aria-hidden="true">
            <span style={{ width: `${tally.total ? (tally.learned / tally.total) * 100 : 0}%` }} />
          </span>
          <span>
            {tally.learned}/{tally.total}
          </span>
          {isNext && <span>{text.next}</span>}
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
        <Link href={step.href}>{text.practice}</Link>
      </Button>
    </li>
  );
}

// Cuối chặng: 5 câu ngẫu nhiên của chặng (Phỏng vấn thử lọc sẵn chủ đề, /interview/mock/?stage=<id>; cổng Pro như Phỏng vấn thử).
function StageCheck({ locale, text, stageId }: { locale: Locale; text: Text; stageId: string }) {
  return (
    <div className="rm-check">
      <div className="min-w-0 flex-1">
        <h3 className="text-item text-foreground">{text.check.title}</h3>
        <p className="text-ui text-muted-foreground">{text.check.body}</p>
      </div>
      <Button asChild size="sm" variant="outline" className="self-start sm:self-center">
        <MemberLink href={`${localePath(locale, "/interview/mock/")}?stage=${stageId}`}>{text.check.action}</MemberLink>
      </Button>
    </div>
  );
}

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

function readHash() {
  return decodeURIComponent(location.hash.slice(1));
}
