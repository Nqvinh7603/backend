"use client";

import { ArrowRight, Mic, Pause, Play, RotateCcw, Timer, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { scoreInterview } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { proStrings } from "@/features/pro/strings";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { TrialNote } from "@/features/pro/trial-note";
import { api } from "@/features/api/client";
import { AnswerBody, FilterSelect, isTypingTarget, useAnswer, usePrefetchAnswer } from "./card-parts";
import { matchesArea, type QuestionCard, type QuestionLevel, type TopicOption } from "./deck";
import { SyncLine } from "./review-screen";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { interviewStrings, type InterviewStrings } from "./strings";
import { stageOfMockSearch } from "./study-path";

const card = "border border-border bg-card";
const TALK_MS = 2 * 60 * 1000;
const LENGTHS = ["5", "10"] as const;

type Setup = { level: "all" | QuestionLevel; area: string; length: (typeof LENGTHS)[number]; hasTimer: boolean };
type Session = { questions: QuestionCard[]; index: number; scores: Record<string, number>; isRevealed: boolean; isDone: boolean };

// Chọn câu ngẫu nhiên, ưu tiên câu chưa từng tự chấm, rồi tới câu điểm thấp.
function pickQuestions(candidates: QuestionCard[], scored: Record<string, { score: number }> | undefined, count: number) {
  const shuffled = [...candidates];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.sort((a, b) => (scored?.[a.id]?.score ?? 0) - (scored?.[b.id]?.score ?? 0)).slice(0, count);
}

// `stages`: một mục lọc cho mỗi chặng của Lộ trình (id "stage:<chặng>"); chỉ chặng ghi trong ?stage=<chặng> (thẻ
// "Phỏng vấn thử chặng này") hiện trong ô lọc và được chọn sẵn. Không có ?stage= thì ô lọc như cũ (Mọi chủ đề + bảy nhóm).
export function InterviewScreen({ locale, questions, topicTitles, areas: groupAreas, stages = [] }: { locale: Locale; questions: QuestionCard[]; topicTitles: Record<string, string>; areas: TopicOption[]; stages?: TopicOption[] }) {
  const text = interviewStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const stageId = useSyncExternalStore(noop, readStageParam, () => "");
  const stageArea = stages.find((option) => option.id === `stage:${stageId}`);
  const areas = useMemo(() => (stageArea ? [stageArea, ...groupAreas] : groupAreas), [stageArea, groupAreas]);
  // area "" = chưa chọn: lấy chặng trong URL nếu có, không thì Mọi chủ đề.
  const [chosen, setSetup] = useState<Setup>({ level: "all", area: "", length: "5", hasTimer: true });
  const setup = useMemo(() => ({ ...chosen, area: chosen.area || stageArea?.id || "all" }), [chosen, stageArea]);
  const [session, setSession] = useState<Session | null>(null);
  // Thành viên chưa Pro: mỗi ngày 1 buổi dùng thử (API giữ lượt; mở lại trong ngày không tốn thêm). Hết lượt: bảng mời Pro.
  const { user } = useCurrentUser();
  const isPro = isProUser(user);
  const [mockAccess, setMockAccess] = useState<"idle" | "checking" | "trial" | "locked">("idle");

  const candidates = useMemo(() => questions.filter((item) => (setup.level === "all" || item.level === setup.level) && matchesArea(areas, setup.area, item.topic)), [questions, setup.level, setup.area, areas]);

  const begin = useCallback(() => {
    setSession({ questions: pickQuestions(candidates, store.interview, Number(setup.length)), index: 0, scores: {}, isRevealed: false, isDone: false });
    window.scrollTo({ top: 0 });
  }, [candidates, store.interview, setup.length]);

  const start = useCallback(() => {
    if (isPro || mockAccess === "trial") return begin();
    setMockAccess("checking");
    api<{ pro: boolean }>("/pro/trial/mock", { method: "POST" })
      .then(() => {
        setMockAccess("trial");
        begin();
      })
      .catch(() => setMockAccess("locked"));
  }, [begin, isPro, mockAccess]);

  if (session) {
    return session.isDone ? (
      <Summary text={text} session={session} onRestart={start} onBack={() => setSession(null)} />
    ) : (
      <QuestionView locale={locale} text={text} session={session} setSession={setSession} topicTitles={topicTitles} hasTimer={setup.hasTimer} isTrial={mockAccess === "trial"} />
    );
  }

  const select = "inline-flex w-auto align-middle text-lead sm:w-auto";
  return (
    <div className="mt-6">
      <section className="max-w-3xl border border-border bg-card p-5 sm:p-7" aria-labelledby="setup-title">
        <h2 id="setup-title" className="sr-only">
          {text.setup}
        </h2>
        {/* Thiết lập viết thành một câu: đọc lên là biết buổi phỏng vấn sẽ ra sao. */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-item text-foreground sm:text-subhead">
          <span>{text.sentence.ask}</span>
          <FilterSelect label={text.length} value={setup.length} className={select} options={LENGTHS.map((value) => ({ value, label: text.questions(Number(value)) }))} onChange={(length) => setSetup({ ...setup, length: length as Setup["length"] })} />
          <FilterSelect label={text.level} value={setup.level} className={select} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setSetup({ ...setup, level: level as Setup["level"] })} />
          <span>{text.sentence.about}</span>
          <FilterSelect label={text.area} value={setup.area} className={select} options={[{ value: "all", label: text.allAreas }, ...areas.map((area) => ({ value: area.id, label: area.label }))]} onChange={(area) => setSetup({ ...setup, area })} />
        </div>
        <div className="mt-3 text-item text-foreground sm:text-subhead">
          <label className="inline-flex cursor-pointer items-center gap-3">
            <span>{text.sentence.timer}</span>
            <input type="checkbox" role="switch" className="peer sr-only" checked={setup.hasTimer} onChange={(event) => setSetup({ ...setup, hasTimer: event.target.checked })} />
            <span aria-hidden="true" className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-border-strong bg-muted transition-colors peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 [&>span]:translate-x-0.5 peer-checked:[&>span]:translate-x-[22px]">
              <span className="size-[18px] rounded-full bg-card transition-transform" />
            </span>
          </label>
        </div>
        <p className="mt-2 text-ui text-muted-foreground">{text.timerHint}</p>
        <div className="mt-7 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
          <Button size="lg" className="h-12 px-6 text-lead font-semibold" disabled={!isHydrated || candidates.length === 0 || mockAccess === "checking" || mockAccess === "locked"} onClick={start}>
            <Mic className="size-5" />
            {text.start}
          </Button>
          <p className="text-ui text-muted-foreground">{candidates.length ? text.available(candidates.length) : text.none}</p>
        </div>
        {user && !isPro && mockAccess !== "locked" && <TrialNote locale={locale} kind="mock" className="mt-5" />}
        <SyncLine text={text} className="mt-5 border-t border-border pt-4" />
      </section>
      {mockAccess === "locked" && (
        <div className="mt-6 max-w-3xl">
          <ProLockPanel locale={locale} variant="mock" />
        </div>
      )}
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
    <div className="mt-6 border border-border p-4">
      <div className="flex items-center gap-3">
        <Timer className={cn("size-5 shrink-0", isTimeUp ? "text-warning" : "text-primary")} />
        <span className={cn("text-2xl font-bold tabular-nums", isTimeUp ? "text-warning" : "text-foreground")} role="timer" aria-live="off">
          {formatClock(remaining)}
        </span>
        <div className="ml-auto flex gap-1">
          {isRunning ? (
            <Button variant="ghost" size="sm" className="h-9" onClick={pause}>
              <Pause className="size-4" />
              {text.timerPause}
            </Button>
          ) : (
            !isTimeUp && (
              <Button variant="ghost" size="sm" className="h-9" onClick={resume}>
                <Play className="size-4" />
                {text.timerStart}
              </Button>
            )
          )}
          <Button variant="ghost" size="icon-sm" className="size-9" onClick={restart} aria-label={text.timerReset} title={text.timerReset}>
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

function QuestionView({ locale, text, session, setSession, topicTitles, hasTimer, isTrial }: { locale: Locale; text: InterviewStrings; session: Session; setSession: (session: Session) => void; topicTitles: Record<string, string>; hasTimer: boolean; isTrial: boolean }) {
  const current = session.questions[session.index];
  const total = session.questions.length;
  const { user } = useCurrentUser();
  // Câu pro chỉ tải khi lật thẻ (mỗi câu pro mới trong ngày tính vào hạn mức), và chỉ khi tài khoản có Pro hoặc đang trong
  // buổi dùng thử hôm nay (API cho vài đáp án pro trong buổi đó).
  const answer = useAnswer(locale, current, (isProUser(user) || isTrial) && session.isRevealed, isTrial);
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
    <div className="mt-6">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="-ml-2 px-2.5" onClick={end}>
            <X className="size-4" />
            {text.exit}
          </Button>
          <Progress value={(session.index / total) * 100} className="h-1 flex-1" aria-label={text.question(session.index + 1, total)} />
          <span className="text-sm font-medium whitespace-nowrap text-muted-foreground tabular-nums">{text.question(session.index + 1, total)}</span>
        </div>

        <article className={cn(card, "mt-6 p-5 sm:p-8")}>
          {current.level && <LevelMeter level={current.level} label={text.levels[current.level]} />}
          <h2 className="mt-3 text-subhead font-bold text-balance text-foreground sm:text-heading">{current.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{topicTitles[current.topic]}</p>

          {hasTimer && !session.isRevealed && <TalkTimer key={current.id} text={text} />}

          {session.isRevealed ? (
            <>
              <div className="mt-6 border-t border-border pt-5">
                <h3 className="mb-3 text-sm font-semibold text-foreground">{text.modelAnswer}</h3>
                <AnswerBody locale={locale} answer={answer} isPro={current.access === "pro"} limitLabel={proStrings(locale).limitInline} lockVariant="mock" loadingLabel={text.loadingAnswer} emptyLabel={text.noAnswer} shortLabel={text.reader.short} tipsLabel={text.reader.tips} followUpsLabel={text.reader.followUps} />
                <p className="mt-4 text-sm">
                  <a href={current.href} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                    {text.source}
                    <ArrowRight className="size-3.5" />
                  </a>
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
                          "flex cursor-pointer flex-col items-center rounded-xl px-1 py-2.5 ring-1 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                          isActive ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border-strong hover:bg-item-hover",
                        )}
                      >
                        <span className="text-lg font-bold tabular-nums">{value}</span>
                        <span className={cn("mt-0.5 text-meta leading-tight", isActive ? "text-primary-foreground/85" : "text-muted-foreground")}>{label}</span>
                      </button>
                    );
                  })}
                </div>
                <Button size="lg" className="mt-5 h-12 w-full text-lead font-semibold" disabled={!score} onClick={next}>
                  {isLast ? text.finish : text.next}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </>
          ) : (
            <Button size="lg" className="mt-6 h-12 w-full text-lead font-semibold" onClick={reveal}>
              {text.reveal}
            </Button>
          )}
          <p className="mt-4 hidden text-center text-xs text-muted-foreground sm:block">{text.keys}</p>
        </article>
      </div>
    </div>
  );
}

function Summary({ text, session, onRestart, onBack }: { text: InterviewStrings; session: Session; onRestart: () => void; onBack: () => void }) {
  const answered = session.questions.filter((item) => session.scores[item.id]);
  const average = answered.length ? answered.reduce((sum, item) => sum + session.scores[item.id], 0) / answered.length : 0;
  const weak = answered.filter((item) => session.scores[item.id] < 3);
  const strong = answered.filter((item) => session.scores[item.id] >= 3);
  return (
    <div className="mt-6">
      <section className={cn(card, "mx-auto max-w-2xl p-6 sm:p-8")} aria-labelledby="summary-title">
        <h2 id="summary-title" className="text-heading text-foreground">
          {text.summary}
        </h2>
        {answered.length ? (
          <>
            <p className="mt-3 text-title text-primary tabular-nums">{text.average(average.toFixed(1))}</p>
            <p className="mt-3 text-base text-muted-foreground">{text.summaryBody(answered.length)}</p>
            <ScoreList title={text.weak} items={weak} scores={session.scores} text={text} />
            <ScoreList title={text.strong} items={strong} scores={session.scores} text={text} />
          </>
        ) : (
          <p className="mt-3 text-base text-muted-foreground">{text.noneAnswered}</p>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" className="h-11 font-semibold" onClick={onRestart} autoFocus>
            <Mic className="size-4" />
            {text.again}
          </Button>
          <Button size="lg" variant="outline" className="h-11" onClick={onBack}>
            {text.back}
          </Button>
        </div>
      </section>
    </div>
  );
}

function ScoreList({ title, items, scores, text }: { title: string; items: QuestionCard[]; scores: Record<string, number>; text: InterviewStrings }) {
  if (!items.length) return null;
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 text-sm">
            <span className="w-8 shrink-0 font-semibold text-foreground tabular-nums">{text.yourScore(scores[item.id])}</span>
            <a href={item.href} className="text-primary hover:underline">
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function noop() {
  return () => {};
}

function readStageParam() {
  return stageOfMockSearch(location.search) ?? "";
}
