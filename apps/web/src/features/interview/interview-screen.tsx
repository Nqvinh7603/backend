"use client";

import { ArrowRight, Mic, Pause, Play, RotateCcw, Timer, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { scoreInterview } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { AnswerBody, FilterSelect, isTypingTarget, Segmented, useAnswer, usePrefetchAnswer } from "@/features/review/card-parts";
import { postHref, type AreaOption, type CardLevel, type DeckCard } from "@/features/review/deck";
import { SyncLine } from "@/features/review/review-screen";
import { reviewStrings } from "@/features/review/strings";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { interviewStrings, type InterviewStrings } from "./strings";

const card = "rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10";
const TALK_MS = 2 * 60 * 1000;
const LENGTHS = ["5", "10"] as const;

type Setup = { level: "all" | CardLevel; area: string; length: (typeof LENGTHS)[number]; hasTimer: boolean };
type Session = { questions: DeckCard[]; index: number; scores: Record<string, number>; isRevealed: boolean; isDone: boolean };

// Chọn câu ngẫu nhiên, ưu tiên câu chưa từng tự chấm, rồi tới câu điểm thấp.
function pickQuestions(candidates: DeckCard[], scored: Record<string, { score: number }> | undefined, count: number) {
  const shuffled = [...candidates];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.sort((a, b) => (scored?.[a.id]?.score ?? 0) - (scored?.[b.id]?.score ?? 0)).slice(0, count);
}

export function InterviewScreen({ locale, questions, postTitles, areas }: { locale: Locale; questions: DeckCard[]; postTitles: Record<string, string>; areas: AreaOption[] }) {
  const text = interviewStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const [setup, setSetup] = useState<Setup>({ level: "all", area: "all", length: "5", hasTimer: true });
  const [session, setSession] = useState<Session | null>(null);

  const candidates = useMemo(() => questions.filter((item) => (setup.level === "all" || item.level === setup.level) && (setup.area === "all" || item.area === setup.area)), [questions, setup.level, setup.area]);

  const start = useCallback(() => {
    setSession({ questions: pickQuestions(candidates, store.interview, Number(setup.length)), index: 0, scores: {}, isRevealed: false, isDone: false });
    window.scrollTo({ top: 0 });
  }, [candidates, store.interview, setup.length]);

  if (session) {
    return session.isDone ? (
      <Summary locale={locale} text={text} session={session} onRestart={start} onBack={() => setSession(null)} />
    ) : (
      <QuestionView locale={locale} text={text} session={session} setSession={setSession} postTitles={postTitles} hasTimer={setup.hasTimer} />
    );
  }

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1100px]">
        <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.title}</h1>
        <p className="mt-2 max-w-2xl text-base leading-[26px] text-muted-foreground">{text.body}</p>

        <section className={cn(card, "mt-8 max-w-2xl p-5 sm:p-6")} aria-labelledby="setup-title">
          <h2 id="setup-title" className="text-lg font-bold text-foreground">
            {text.setup}
          </h2>
          <div className="mt-5 space-y-5">
            <Field label={text.level}>
              <Segmented label={text.level} value={setup.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setSetup({ ...setup, level })} />
            </Field>
            <Field label={text.area}>
              <FilterSelect label={text.area} value={setup.area} className="sm:w-72" options={[{ value: "all", label: text.allAreas }, ...areas.map((area) => ({ value: area.id, label: area.label }))]} onChange={(area) => setSetup({ ...setup, area })} />
            </Field>
            <Field label={text.length}>
              <Segmented label={text.length} value={setup.length} options={LENGTHS.map((value) => ({ value, label: text.questions(Number(value)) }))} onChange={(length) => setSetup({ ...setup, length })} className="w-fit" />
            </Field>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-muted/60 p-3.5">
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={setup.hasTimer} onChange={(event) => setSetup({ ...setup, hasTimer: event.target.checked })} />
              <span>
                <span className="block text-sm font-semibold text-foreground">{text.timer}</span>
                <span className="block text-sm text-muted-foreground">{text.timerHint}</span>
              </span>
            </label>
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button size="lg" className="h-12 rounded-xl px-6 text-base font-semibold" disabled={!isHydrated || candidates.length === 0} onClick={start}>
              <Mic className="size-5" />
              {text.start}
            </Button>
            <p className="text-sm text-muted-foreground">{candidates.length ? text.available(candidates.length) : text.none}</p>
          </div>
          <SyncLine text={reviewStrings(locale)} className="mt-5 border-t border-border pt-4" />
        </section>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-foreground">{label}</p>
      {children}
    </div>
  );
}

// Đồng hồ nói to: đếm ngược 2 phút từ lúc hiện câu hỏi. Gắn key theo câu và chỉ hiện trước khi mở đáp án,
// nên đổi câu hay mở đáp án là đồng hồ tự dừng.
function TalkTimer({ text }: { text: InterviewStrings }) {
  const [clock, setClock] = useState(() => ({ elapsed: 0, startedAt: Date.now() as number | null }));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const { startedAt, elapsed: before } = clock;
    if (startedAt === null) return;
    const id = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (before + time - startedAt >= TALK_MS) setClock({ elapsed: TALK_MS, startedAt: null });
    }, 250);
    return () => window.clearInterval(id);
  }, [clock]);
  const elapsed = Math.min(TALK_MS, clock.elapsed + (clock.startedAt !== null ? Math.max(0, now - clock.startedAt) : 0));
  const remaining = TALK_MS - elapsed;
  const isRunning = clock.startedAt !== null;
  const isTimeUp = remaining <= 0;
  const pause = () => {
    const time = Date.now();
    setClock((previous) => (previous.startedAt === null ? previous : { elapsed: Math.min(TALK_MS, previous.elapsed + time - previous.startedAt), startedAt: null }));
  };
  const resume = () => {
    const time = Date.now();
    setNow(time);
    setClock((previous) => (previous.startedAt !== null ? previous : { ...previous, startedAt: time }));
  };
  const restart = () => {
    const time = Date.now();
    setNow(time);
    setClock({ elapsed: 0, startedAt: time });
  };
  return (
    <div className="mt-6 rounded-xl bg-muted/60 p-4">
      <div className="flex items-center gap-3">
        <Timer className={cn("size-5 shrink-0", isTimeUp ? "text-warning" : "text-primary")} />
        <span className={cn("text-2xl font-bold tabular-nums", isTimeUp ? "text-warning" : "text-foreground")} role="timer" aria-live="off">
          {formatClock(remaining)}
        </span>
        <div className="ml-auto flex gap-1">
          {isRunning ? (
            <Button variant="ghost" size="sm" className="h-9 rounded-lg" onClick={pause}>
              <Pause className="size-4" />
              {text.timerPause}
            </Button>
          ) : (
            !isTimeUp && (
              <Button variant="ghost" size="sm" className="h-9 rounded-lg" onClick={resume}>
                <Play className="size-4" />
                {text.timerStart}
              </Button>
            )
          )}
          <Button variant="ghost" size="icon-sm" className="size-9 rounded-lg" onClick={restart} aria-label={text.timerReset} title={text.timerReset}>
            <RotateCcw className="size-4" />
          </Button>
        </div>
      </div>
      <Progress value={(elapsed / TALK_MS) * 100} className="mt-3 h-1" aria-hidden="true" />
      {isTimeUp && <p className="mt-3 text-sm font-medium text-warning">{text.timeUp}</p>}
    </div>
  );
}

function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function QuestionView({ locale, text, session, setSession, postTitles, hasTimer }: { locale: Locale; text: InterviewStrings; session: Session; setSession: (session: Session) => void; postTitles: Record<string, string>; hasTimer: boolean }) {
  const current = session.questions[session.index];
  const total = session.questions.length;
  const answer = useAnswer(locale, current);
  usePrefetchAnswer(locale, session.questions[session.index + 1]);
  const score = session.scores[current.id];
  const isLast = session.index === total - 1;
  const savedRef = useRef(new Set<string>());

  // Ghi điểm vào tiến độ khi rời câu (Câu tiếp / Kết thúc), để bấm đổi điểm nhiều lần chỉ tính một lần.
  const commit = useCallback(() => {
    if (score && !savedRef.current.has(current.id)) {
      savedRef.current.add(current.id);
      scoreInterview(current.id, score);
    }
  }, [current.id, score]);

  const reveal = useCallback(() => setSession({ ...session, isRevealed: true }), [session, setSession]);
  const setScore = useCallback((value: number) => setSession({ ...session, scores: { ...session.scores, [current.id]: value } }), [current.id, session, setSession]);
  const next = useCallback(() => {
    commit();
    setSession(isLast ? { ...session, isDone: true } : { ...session, index: session.index + 1, isRevealed: false });
    window.scrollTo({ top: 0 });
  }, [commit, isLast, session, setSession]);
  const end = useCallback(() => {
    commit();
    setSession({ ...session, isDone: true, questions: session.questions.filter((item) => session.scores[item.id]) });
  }, [commit, session, setSession]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (!session.isRevealed && event.key === " ") {
        event.preventDefault();
        reveal();
      } else if (session.isRevealed && /^[1-5]$/.test(event.key)) setScore(Number(event.key));
      else if (session.isRevealed && score && event.key === "Enter") {
        event.preventDefault();
        next();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session.isRevealed, score, reveal, setScore, next]);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="-ml-2 h-9 rounded-xl px-2.5" onClick={end}>
            <X className="size-4" />
            {text.exit}
          </Button>
          <Progress value={(session.index / total) * 100} className="h-1.5 flex-1" aria-label={text.question(session.index + 1, total)} />
          <span className="text-sm font-medium whitespace-nowrap text-muted-foreground tabular-nums">{text.question(session.index + 1, total)}</span>
        </div>

        <article className={cn(card, "mt-6 p-5 sm:p-8")}>
          {current.level && <LevelMeter level={current.level} label={text.levels[current.level]} />}
          <h2 className="mt-3 text-xl leading-8 font-bold text-balance text-foreground sm:text-2xl sm:leading-9">{current.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{postTitles[current.slug]}</p>

          {hasTimer && !session.isRevealed && <TalkTimer key={current.id} text={text} />}

          {session.isRevealed ? (
            <>
              <div className="mt-6 border-t border-border pt-5">
                <h3 className="mb-3 text-sm font-semibold text-foreground">{text.modelAnswer}</h3>
                <AnswerBody html={answer} loadingLabel={text.loadingAnswer} emptyLabel={text.noAnswer} />
                <p className="mt-4 text-sm">
                  <a href={postHref(locale, current)} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                    {text.source}
                    <ArrowRight className="size-3.5" />
                  </a>
                  <span className="ml-2 text-muted-foreground">{text.sourceHint}</span>
                </p>
              </div>
              <div className="mt-6 border-t border-border pt-5">
                <p id="score-label" className="text-sm font-semibold text-foreground">
                  {text.scorePrompt}
                </p>
                <div role="radiogroup" aria-labelledby="score-label" className="mt-3 grid grid-cols-5 gap-2">
                  {text.scores.map((label, index) => {
                    const value = index + 1;
                    const isActive = score === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        onClick={() => setScore(value)}
                        className={cn(
                          "flex flex-col items-center rounded-xl px-1 py-2.5 ring-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          isActive ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border-strong hover:bg-item-hover",
                        )}
                      >
                        <span className="text-lg font-bold tabular-nums">{value}</span>
                        <span className={cn("mt-0.5 text-[11px] leading-tight", isActive ? "text-primary-foreground/85" : "text-muted-foreground")}>{label}</span>
                      </button>
                    );
                  })}
                </div>
                <Button size="lg" className="mt-5 h-12 w-full rounded-xl text-base font-semibold" disabled={!score} onClick={next}>
                  {isLast ? text.finish : text.next}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </>
          ) : (
            <Button size="lg" className="mt-6 h-12 w-full rounded-xl text-base font-semibold" onClick={reveal}>
              {text.reveal}
            </Button>
          )}
          <p className="mt-4 hidden text-center text-xs text-muted-foreground sm:block">{text.keys}</p>
        </article>
      </div>
    </div>
  );
}

function Summary({ locale, text, session, onRestart, onBack }: { locale: Locale; text: InterviewStrings; session: Session; onRestart: () => void; onBack: () => void }) {
  const answered = session.questions.filter((item) => session.scores[item.id]);
  const average = answered.length ? answered.reduce((sum, item) => sum + session.scores[item.id], 0) / answered.length : 0;
  const weak = answered.filter((item) => session.scores[item.id] < 3);
  const strong = answered.filter((item) => session.scores[item.id] >= 3);
  return (
    <div className="px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <section className={cn(card, "mx-auto max-w-2xl p-6 sm:p-8")} aria-labelledby="summary-title">
        <h1 id="summary-title" className="text-2xl font-extrabold text-foreground">
          {text.summary}
        </h1>
        {answered.length ? (
          <>
            <p className="mt-3 text-4xl font-extrabold text-primary tabular-nums">{text.average(average.toFixed(1))}</p>
            <p className="mt-3 text-base text-muted-foreground">{text.summaryBody(answered.length)}</p>
            <ScoreList title={text.weak} items={weak} scores={session.scores} locale={locale} text={text} />
            <ScoreList title={text.strong} items={strong} scores={session.scores} locale={locale} text={text} />
          </>
        ) : (
          <p className="mt-3 text-base text-muted-foreground">{text.noneAnswered}</p>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" className="h-11 rounded-xl font-semibold" onClick={onRestart} autoFocus>
            <Mic className="size-4" />
            {text.again}
          </Button>
          <Button size="lg" variant="outline" className="h-11 rounded-xl" onClick={onBack}>
            {text.back}
          </Button>
        </div>
      </section>
    </div>
  );
}

function ScoreList({ title, items, scores, locale, text }: { title: string; items: DeckCard[]; scores: Record<string, number>; locale: Locale; text: InterviewStrings }) {
  if (!items.length) return null;
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 text-sm">
            <span className="w-8 shrink-0 font-semibold text-foreground tabular-nums">{text.yourScore(scores[item.id])}</span>
            <a href={postHref(locale, item)} className="text-primary hover:underline">
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
