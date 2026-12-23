"use client";

import { ArrowRight, Check, CloudCheck, CloudOff, HardDrive, Layers, LoaderCircle, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { Progress } from "@/components/ui/progress";
import { TweenNumber } from "@/components/ui/tween-number";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { BOX_DAYS, buildQueue, isDue } from "@/features/progress/leitner";
import { dayLog, gradeCard, logActivity, streak } from "@/features/progress/store";
import { refreshNow, useHydrated, useNow, useProgress, useSyncStatus } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { proStrings } from "@/features/pro/strings";
import { AnswerBody, FilterSelect, isTypingTarget, useAnswer, usePrefetchAnswer } from "./card-parts";
import { matchesArea, type QuestionCard, type QuestionLevel, type TopicOption } from "./deck";
import { interviewStrings, type InterviewStrings } from "./strings";

// Ôn lại: câu đến hạn theo lịch Leitner (cùng kho tiến độ với bản cũ, khoá theo id câu) rồi tới câu chưa học.
const SESSION_SIZE = 20;

type Filters = { level: "all" | QuestionLevel; area: string };
type Session = { queue: QuestionCard[]; index: number; missed: QuestionCard[]; known: number; isPractice: boolean; isRevealed: boolean };
type Pile = { key: string; label: string; total: number; due: number };

export function ReviewScreen({ locale, questions, topics }: { locale: Locale; questions: QuestionCard[]; topics: TopicOption[] }) {
  const text = interviewStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const [filters, setFilters] = useState<Filters>({ level: "all", area: "all" });
  const [session, setSession] = useState<Session | null>(null);
  const now = useNow();

  const { user } = useCurrentUser();
  const canReadPro = isProUser(user);
  // Chưa có Pro: hàng ôn chỉ gồm câu free (câu pro cần đáp án đầy đủ, chỉ có ở Pro).
  const matching = useMemo(() => questions.filter((item) => (canReadPro || item.access === "free") && (filters.level === "all" || item.level === filters.level) && matchesArea(topics, filters.area, item.topic)), [questions, filters, canReadPro, topics]);

  // Chồng câu theo hộp Leitner (chỉ để hiển thị; lịch ôn vẫn do leitner.ts quyết).
  const piles = useMemo<Pile[]>(() => {
    const list: Pile[] = [{ key: "new", label: text.review.unseen, total: 0, due: 0 }, ...BOX_DAYS.map((days, index) => ({ key: `box-${index + 1}`, label: text.review.box(days), total: 0, due: 0 }))];
    for (const item of matching) {
      const schedule = store.cards?.[item.id];
      const pile = schedule ? list[Math.min(Math.max(schedule.box, 1), BOX_DAYS.length)] : list[0];
      pile.total++;
      if (isDue(schedule, now)) pile.due++;
    }
    return list;
  }, [matching, store.cards, now, text]);

  const start = useCallback(() => {
    const time = refreshNow();
    setSession({ queue: buildQueue(matching, store.cards, time, SESSION_SIZE), index: 0, missed: [], known: 0, isPractice: false, isRevealed: false });
    window.scrollTo({ top: 0 });
  }, [matching, store.cards]);

  if (session) {
    return (
      <SessionView
        locale={locale}
        text={text}
        session={session}
        setSession={setSession}
        onExit={() => {
          refreshNow();
          setSession(null);
        }}
        onRestart={start}
      />
    );
  }

  const due = piles.reduce((sum, pile) => sum + pile.due, 0);
  const startCount = Math.min(SESSION_SIZE, due + piles[0].total);
  const today = dayLog(store, 0, now);
  const days = streak(store, now);

  return (
    <div className="mt-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <FilterSelect label={text.area} value={filters.area} options={[{ value: "all", label: text.allAreas }, ...topics.map((topic) => ({ value: topic.id, label: topic.label }))]} onChange={(area) => setFilters({ ...filters, area })} className="sm:w-64" />
        <FilterSelect label={text.level} value={filters.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setFilters({ ...filters, level: level as Filters["level"] })} className="sm:w-40" />
      </div>

      <section className="mt-5 grid overflow-clip rounded-2xl border border-border bg-card shadow-card lg:grid-cols-[minmax(0,1fr)_16rem]" aria-labelledby="boxes-title">
        <div className="min-w-0 p-5 sm:p-6">
          <h2 id="boxes-title" className="text-item text-foreground">
            {text.review.boxesTitle}
          </h2>
          <LeitnerBoxes text={text} piles={piles} isHydrated={isHydrated} />
          <Button size="lg" className="mt-6 h-12 w-full text-lead font-semibold" disabled={!isHydrated || startCount === 0} onClick={start}>
            <Layers className="size-5" />
            {text.review.start(startCount)}
          </Button>
          {isHydrated && startCount === 0 && <p className="mt-3 text-ui text-muted-foreground">{text.review.nothing}</p>}
        </div>
        <aside className="border-t border-border p-5 sm:p-6 lg:border-t-0 lg:border-l">
          <h2 className="text-ui font-semibold text-foreground">{text.review.today}</h2>
          <p className="mt-2 text-title text-foreground tabular-nums">{isHydrated ? today.cards : "–"}</p>
          <p className="text-ui text-muted-foreground">{text.review.answeredToday}</p>
          <p className="mt-4 text-ui text-foreground">{text.review.streak(isHydrated ? days : 0)}</p>
          <SyncLine text={text} className="mt-4 border-t border-border pt-4" />
        </aside>
      </section>
    </div>
  );
}

// Năm hộp Leitner và chồng câu chưa học: cao theo số câu (thang căn bậc hai để hộp nhỏ vẫn thấy), phần đến hạn tô màu nhấn.
function LeitnerBoxes({ text, piles, isHydrated }: { text: InterviewStrings; piles: Pile[]; isHydrated: boolean }) {
  const max = Math.max(1, ...piles.map((pile) => pile.total));
  return (
    <ol className="mt-5 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
      {piles.map((pile, index) => {
        const height = isHydrated && pile.total ? 12 + Math.sqrt(pile.total / max) * 84 : 4;
        const dueShare = pile.total ? pile.due / pile.total : 0;
        return (
          <li key={pile.key} className="flex flex-col">
            <div className="flex h-24 items-end">
              <div className="pile-rise relative w-full overflow-clip rounded-md border border-border-strong bg-background" style={{ height, animationDelay: `${index * 70}ms` }}>
                {dueShare > 0 && <div className="absolute inset-x-0 bottom-0 bg-primary/85" style={{ height: `${dueShare * 100}%` }} />}
              </div>
            </div>
            <p className="mt-2 text-subhead font-bold text-foreground tabular-nums">{isHydrated ? pile.total : "–"}</p>
            <p className="text-meta text-muted-foreground">{pile.label}</p>
            {isHydrated && pile.due > 0 && <p className="text-meta font-semibold text-primary">{text.review.dueOf(pile.due)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function SyncLine({ text, className }: { text: Pick<InterviewStrings, "sync">; className?: string }) {
  const status = useSyncStatus();
  const isHydrated = useHydrated();
  if (!isHydrated) return null;
  const Icon = { local: HardDrive, syncing: LoaderCircle, synced: CloudCheck, error: CloudOff }[status];
  return (
    <p className={cn("flex items-start gap-2 text-meta text-muted-foreground", className)} role="status">
      <Icon className={cn("mt-0.5 size-3.5 shrink-0", status === "syncing" && "animate-spin motion-reduce:animate-none", status === "synced" && "text-success", status === "error" && "text-warning")} />
      {text.sync[status]}
    </p>
  );
}

function SessionView({ locale, text, session, setSession, onExit, onRestart }: { locale: Locale; text: InterviewStrings; session: Session; setSession: (session: Session) => void; onExit: () => void; onRestart: () => void }) {
  const current = session.queue[session.index];
  const { user } = useCurrentUser();
  // Câu pro chỉ tải khi lật thẻ (mỗi câu pro mới trong ngày tính vào hạn mức), và chỉ khi tài khoản có Pro.
  const answer = useAnswer(locale, current, isProUser(user) && session.isRevealed);
  usePrefetchAnswer(locale, session.queue[session.index + 1]);
  const total = session.queue.length;

  const reveal = useCallback(() => setSession({ ...session, isRevealed: true }), [session, setSession]);
  const grade = useCallback(
    (remembered: boolean) => {
      if (!current) return;
      if (session.isPractice) logActivity("cards");
      else gradeCard(current.id, remembered);
      setSession({ ...session, index: session.index + 1, isRevealed: false, known: session.known + (remembered ? 1 : 0), missed: remembered ? session.missed : [...session.missed, current] });
    },
    [current, session, setSession],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (event.key === "Escape") return onExit();
      if (!current) return;
      if (!session.isRevealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        reveal();
      } else if (session.isRevealed && event.key === "1") grade(false);
      else if (session.isRevealed && event.key === "2") grade(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, session.isRevealed, reveal, grade, onExit]);

  return (
    <div className="mx-auto mt-6 max-w-[44rem]">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" className="-ml-2 px-2.5" onClick={onExit}>
          <X className="size-4" />
          {text.exit}
        </Button>
        <Progress value={total ? (Math.min(session.index, total) / total) * 100 : 0} className="h-1 flex-1" aria-label={text.review.progress(session.index, total)} />
        <span className="w-12 text-right text-ui font-medium text-muted-foreground tabular-nums">{text.review.progress(Math.min(session.index, total), total)}</span>
        {/* Bấm "Nhớ": dấu tích vẽ lại một lần (key theo số câu nhớ), ô cố định nên không đẩy gì. */}
        <span className="flex size-4 shrink-0 items-center text-success" aria-hidden="true">
          {session.known > 0 && <CheckDraw key={session.known} />}
        </span>
      </div>

      {current ? (
        <article key={current.id} className="fade-up mt-5 border border-border bg-card p-5 sm:p-7" aria-live="polite">
          {current.level && <LevelMeter level={current.level} label={text.levels[current.level]} />}
          <h2 className="mt-2 text-subhead font-bold text-balance text-foreground sm:text-heading">{current.title}</h2>
          {session.isRevealed ? (
            <>
              <div className="mt-5 border-t border-border pt-5">
                <AnswerBody locale={locale} answer={answer} isPro={current.access === "pro"} limitLabel={proStrings(locale).limitInline} lockVariant="review" loadingLabel={text.loadingAnswer} emptyLabel={text.reader.noAnswer} shortLabel={text.reader.short} tipsLabel={text.reader.tips} followUpsLabel={text.reader.followUps} />
                <Link href={current.href} prefetch={false} className="mt-4 inline-flex h-9 items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                  {text.source}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Button variant="outline" size="lg" className="h-12 text-lead font-semibold" onClick={() => grade(false)}>
                  <RotateCcw className="size-4" />
                  {text.review.forgot}
                  <Kbd>1</Kbd>
                </Button>
                <Button size="lg" className="h-12 text-lead font-semibold" onClick={() => grade(true)}>
                  <Check className="size-4" />
                  {text.review.gotIt}
                  <Kbd inverted>2</Kbd>
                </Button>
              </div>
            </>
          ) : (
            <Button size="lg" className="mt-7 h-12 w-full text-base font-semibold" onClick={reveal} autoFocus>
              {text.review.reveal}
              <Kbd inverted>Space</Kbd>
            </Button>
          )}
        </article>
      ) : (
        <Finished
          text={text}
          session={session}
          onRetry={() => setSession({ queue: session.missed, index: 0, missed: [], known: 0, isPractice: true, isRevealed: false })}
          onRestart={onRestart}
          onExit={onExit}
        />
      )}
    </div>
  );
}

function Kbd({ children, inverted }: { children: string; inverted?: boolean }) {
  return <kbd className={cn("ml-1 hidden rounded-sm px-1.5 py-0.5 font-sans text-meta font-medium sm:inline", inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted text-muted-foreground")}>{children}</kbd>;
}

function Finished({ text, session, onRetry, onRestart, onExit }: { text: InterviewStrings; session: Session; onRetry: () => void; onRestart: () => void; onExit: () => void }) {
  const store = useProgress();
  const total = session.queue.length;
  const days = streak(store);
  return (
    <section className="mt-5 border border-border bg-card p-6 sm:p-7" aria-labelledby="finished-title">
      <h2 id="finished-title" className="text-heading text-foreground">
        {text.review.finished}
      </h2>
      <p className="mt-2 text-title text-primary">
        <TweenNumber value={session.known} format={(value) => text.review.score(Math.round(value), total)} />
      </p>
      <p className="mt-2 text-ui text-muted-foreground">{session.isPractice ? text.review.practiceDone : text.review.finishedBody(total)}</p>
      {days > 0 && (
        <p className="mt-2 text-ui font-medium text-foreground">
          <TweenNumber value={days} format={(value) => text.review.streak(Math.max(1, Math.round(value)))} delay={320} />
        </p>
      )}
      {session.missed.length > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-ui font-bold text-foreground">{text.review.missedTitle}</h3>
          <ul className="mt-2 space-y-1.5 text-ui">
            {session.missed.map((item) => (
              <li key={item.id}>
                <Link href={item.href} prefetch={false} className="text-primary hover:underline">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {session.missed.length > 0 && (
          <Button size="lg" className="h-11 font-semibold" onClick={onRetry} autoFocus>
            <RotateCcw className="size-4" />
            {text.review.retry(session.missed.length)}
          </Button>
        )}
        <Button size="lg" variant={session.missed.length ? "outline" : "default"} className="h-11 font-semibold" onClick={onRestart} autoFocus={!session.missed.length}>
          <Layers className="size-4" />
          {text.review.again}
        </Button>
        <Button size="lg" variant="ghost" className="h-11" onClick={onExit}>
          {text.review.back}
        </Button>
      </div>
    </section>
  );
}
