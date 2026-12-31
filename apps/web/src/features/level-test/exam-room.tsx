"use client";

import { AlertTriangle, ArrowRight, Check, Code2, Expand, Loader2, Play, Send, SkipForward, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { fetchExercise, fetchRun, type CodeExercise, type Run } from "@/features/coderun/api";
import { JavaEditor } from "@/features/coderun/java-editor";
import { pollDelay } from "@/features/coderun/poll";
import { StatementView } from "@/features/coderun/statement-view";
import { isTypingTarget } from "@/features/interview/card-parts";
import { QuizText } from "@/features/interview/quiz-text";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { answerQuestion, fetchQuestion, finishCode, runCode, sendSignals, startAttempt } from "./api";
import { FOCUS_LIMIT, formatClock, insertedChars, questionLevelLabel, secondsUntil, timeFraction, type Attempt, type ShownQuestion } from "./scoring";
import { levelTestStrings } from "./strings";

// Phòng thi (09/12/2026, phương án A "phòng thi tập trung"): một lớp phủ kín màn hình trên khung app (không menu, không
// sidebar), xin toàn màn hình, thanh trên chỉ có vòng / tiến độ / đồng hồ / Thoát. Vòng 1: mỗi màn một câu, đồng hồ 60 giây
// theo giờ API (hết giờ thì hỏi lại API, API tự đóng câu và mở câu sau). Vòng 2 (Pro): đề trái, editor phải, 25 phút.
// Chống gian lận (răn đe + ghi nhận, không chặn được hết AI): chặn chép / cắt / chuột phải trên đề, chặn dán vào editor,
// đếm rời tab / cửa sổ và thoát toàn màn hình (cảnh báo ngay trên màn), đo lần chèn code lớn nhất; API chấm cờ.
type Signals = { focusLosses: number; fullscreenExits: number; pasteAttempts: number; maxInsert: number };
const LETTERS = ["A", "B", "C", "D"];

export function ExamRoom({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const router = useRouter();
  const { user, isLoading } = useCurrentUser();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signals = useAntiCheat(attempt?.status === "done" ? null : (attempt?.id ?? null));

  // Vào phòng: lấy bài đang mở (hoặc mở bài mới nếu còn lượt). Hết lượt / lỗi thì về trang giới thiệu.
  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/level-test/"))}`);
      return;
    }
    let isCancelled = false;
    startAttempt(locale)
      .then((value) => {
        if (!isCancelled) setAttempt(value);
      })
      .catch((cause: unknown) => {
        if (isCancelled) return;
        if (cause instanceof ApiError && cause.status === 429) router.replace(localePath(locale, "/level-test/"));
        else setError(t.error);
      });
    return () => {
      isCancelled = true;
    };
  }, [isLoading, user, locale, router, t.error]);

  useEffect(() => {
    if (attempt?.status === "done") router.replace(`${localePath(locale, "/level-test/result/")}?id=${attempt.id}`);
  }, [attempt, locale, router]);

  const round = attempt?.status === "coding" ? t.roundTwo : t.roundOne;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-background" role="main" aria-label={t.examLabel}>
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 sm:px-6">
        <span className="text-ui font-semibold text-foreground">{t.examLabel}</span>
        <span className="hidden text-meta text-muted-foreground sm:inline">· {round}</span>
        <div className="ml-auto flex items-center gap-2">
          <FullscreenButton label={t.fullscreen} />
          <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
            <Link href={localePath(locale, "/level-test/")} title={t.exitHint}>
              <X />
              {t.leave}
            </Link>
          </Button>
        </div>
      </header>
      {signals.warning > 0 && <FocusWarning locale={locale} count={signals.focusLosses} onClose={signals.dismiss} />}
      {error ? (
        <p className="m-auto p-6 text-ui text-muted-foreground">{error}</p>
      ) : !attempt ? (
        <p className="m-auto flex items-center gap-2 p-6 text-ui text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t.starting}
        </p>
      ) : attempt.status === "mcq" ? (
        <McqRound key={attempt.id} locale={locale} attempt={attempt} onChange={setAttempt} />
      ) : attempt.status === "coding" ? (
        <CodingRound key={attempt.id} locale={locale} attempt={attempt} onChange={setAttempt} onInsert={signals.recordInsert} onPaste={signals.recordPaste} />
      ) : null}
    </div>
  );
}

// --- vòng 1 ---------------------------------------------------------------------------------------------------

function McqRound({ locale, attempt, onChange }: { locale: Locale; attempt: Attempt; onChange: (attempt: Attempt) => void }) {
  const t = levelTestStrings(locale);
  const [question, setQuestion] = useState<ShownQuestion | null>(null);
  const [state, setState] = useState<{ attempt: Attempt; skew: number }>(() => ({ attempt, skew: Date.now() - Date.parse(attempt.serverNow) }));
  const [choice, setChoice] = useState<number | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [copyNote, setCopyNote] = useState(false);
  const now = useNow(250);
  const current = state.attempt.current;
  const left = secondsUntil(current?.deadline ?? null, now, state.skew);
  const isTimeUp = Boolean(current?.deadline) && left <= 0;

  // Chữ câu đang tính giờ (hỏi API bằng phiên này qua route của web). Đổi câu (hay reload tăng) thì tải lại.
  const [reload, setReload] = useState(0);
  const position = current?.position;
  useEffect(() => {
    let isCancelled = false;
    fetchQuestion(locale, attempt.id)
      .then((body) => {
        if (isCancelled) return;
        setState({ attempt: body.attempt, skew: Date.now() - Date.parse(body.attempt.serverNow) });
        setQuestion(body.question);
        setChoice(null);
        if (body.attempt.status !== "mcq") onChange(body.attempt);
      })
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [attempt.id, locale, onChange, position, reload]);

  // Hết 60 giây: đợi qua phần dung sai của API rồi hỏi lại, API đóng câu này và mở câu sau.
  useEffect(() => {
    if (!isTimeUp) return;
    const timer = window.setTimeout(() => setReload((value) => value + 1), 3_500);
    return () => window.clearTimeout(timer);
  }, [isTimeUp, reload]);

  const submit = useCallback(
    async (option: number | null) => {
      if (!current || isBusy || isTimeUp) return;
      setBusy(true);
      try {
        const next = await answerQuestion(attempt.id, current.position, option);
        setQuestion(null);
        setState({ attempt: next, skew: Date.now() - Date.parse(next.serverNow) });
        if (next.status !== "mcq") onChange(next);
      } catch {
        setReload((value) => value + 1);
      } finally {
        setBusy(false);
      }
    },
    [attempt.id, current, isBusy, isTimeUp, onChange],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const slot = ["1", "2", "3", "4"].indexOf(event.key);
      if (slot !== -1) setChoice(slot);
      else if (event.key === "Enter" && choice !== null) void submit(choice);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choice, submit]);

  const blockCopy = (event: ClipboardEvent | React.MouseEvent) => {
    event.preventDefault();
    setCopyNote(true);
  };

  const total = state.attempt.total;
  const index = current ? current.position + 1 : total;
  const isLast = index >= total;
  const fraction = timeFraction(left, state.attempt.secondsPerQuestion);
  return (
    <div className="flex flex-1 flex-col">
      <div className="h-1 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full transition-[width] duration-200 ease-linear", left <= 10 ? "bg-destructive" : "bg-primary")} style={{ width: `${fraction * 100}%` }} />
      </div>
      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex items-center gap-4">
          <span className="text-ui font-semibold tabular-nums text-foreground">{t.counter(index, total)}</span>
          <Segments total={total} done={state.attempt.answered} />
          <span className={cn("ml-auto shrink-0 text-subhead font-bold tabular-nums", left <= 10 ? "text-destructive" : "text-foreground")} aria-live="off">
            {formatClock(Math.max(0, left))}
          </span>
        </div>
        {!question || !current ? (
          <p className="mt-10 flex items-center gap-2 text-ui text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t.loading}
          </p>
        ) : (
          <article key={current.position} className="mt-6 rounded-2xl border border-border bg-card p-5 select-none sm:p-8" onCopy={blockCopy} onCut={blockCopy} onContextMenu={blockCopy}>
            <LevelMeter level={current.level} label={questionLevelLabel(current.level)} />
            <h1 className="mt-3 text-subhead text-pretty text-foreground sm:text-title-sm">
              <QuizText text={question.question} />
            </h1>
            <div role="radiogroup" aria-label={t.options} className="mt-6 grid gap-2.5">
              {question.options.map((option, slot) => {
                const isPicked = choice === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    role="radio"
                    aria-checked={isPicked}
                    disabled={isBusy || isTimeUp}
                    onClick={() => setChoice(slot)}
                    className={cn("flex w-full items-start gap-3 border px-4 py-3.5 text-left text-body transition-colors disabled:opacity-60", isPicked ? "border-primary bg-primary/5 text-foreground" : "border-border-strong bg-card hover:border-primary hover:bg-primary/5")}
                  >
                    <span className={cn("flex size-6 shrink-0 items-center justify-center border text-meta font-semibold", isPicked ? "border-primary bg-primary text-primary-foreground" : "border-border-strong text-muted-foreground")} aria-hidden>
                      {LETTERS[slot]}
                    </span>
                    <span className="min-w-0 pt-0.5">
                      <QuizText text={option} />
                    </span>
                  </button>
                );
              })}
            </div>
            {isTimeUp ? (
              <p className="mt-6 flex items-center gap-2 text-ui text-muted-foreground" aria-live="polite">
                <Loader2 className="size-4 animate-spin" />
                {t.timeUp}
              </p>
            ) : (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <Button size="lg" onClick={() => void submit(choice)} disabled={choice === null || isBusy}>
                  {isBusy ? <Loader2 className="animate-spin" /> : isLast ? <Check /> : <ArrowRight />}
                  {isLast ? t.submitLast : t.next}
                </Button>
                <Button size="lg" variant="ghost" className="text-muted-foreground" onClick={() => void submit(null)} disabled={isBusy}>
                  <SkipForward />
                  {t.skip}
                </Button>
                <span className="ml-auto hidden text-meta text-muted-foreground lg:inline">{t.keys}</span>
              </div>
            )}
            {copyNote && <p className="mt-3 text-meta text-muted-foreground">{t.copyBlocked}</p>}
          </article>
        )}
      </div>
    </div>
  );
}

// Thanh tiến độ dạng đoạn: mỗi câu một đoạn, đoạn đã qua tô màu.
function Segments({ total, done }: { total: number; done: number }) {
  return (
    <div className="flex min-w-0 flex-1 gap-0.5" aria-hidden>
      {Array.from({ length: total }, (_, index) => (
        <span key={index} className={cn("h-1.5 flex-1", index < done ? "bg-primary" : "bg-muted")} />
      ))}
    </div>
  );
}

// --- vòng 2 ---------------------------------------------------------------------------------------------------

function CodingRound({ locale, attempt, onChange, onInsert, onPaste }: { locale: Locale; attempt: Attempt; onChange: (attempt: Attempt) => void; onInsert: (chars: number) => void; onPaste: () => void }) {
  const t = levelTestStrings(locale);
  const [exercise, setExercise] = useState<CodeExercise | null>(null);
  const [tab, setTab] = useState<"problem" | "code">("problem");
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<"RUN" | "SUBMIT" | "FINISH" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const source = useRef("");
  const finishing = useRef(false);
  const [skew] = useState(() => Date.now() - Date.parse(attempt.serverNow));
  const now = useNow(1000);
  const left = secondsUntil(attempt.code?.deadline ?? null, now, skew);
  const problem = attempt.code?.problem;

  useEffect(() => {
    if (!problem) return;
    let isCancelled = false;
    fetchExercise(problem, locale)
      .then((value) => {
        if (isCancelled) return;
        source.current = value.starter;
        setExercise(value);
      })
      .catch(() => !isCancelled && setNote(t.error));
    return () => {
      isCancelled = true;
    };
  }, [problem, locale, t.error]);

  const execute = useCallback(
    async (mode: "RUN" | "SUBMIT") => {
      if (busy) return;
      setBusy(mode);
      setNote(null);
      try {
        const job = await runCode(attempt.id, mode, source.current);
        let current: Run | null = null;
        for (let step = 0; step < 80; step++) {
          await new Promise((resolve) => window.setTimeout(resolve, pollDelay(step)));
          current = await fetchRun(job.id);
          setRun(current);
          if (current.status === "DONE" || current.status === "FAILED") break;
        }
      } catch (cause) {
        setNote(cause instanceof Error ? cause.message : t.error);
      } finally {
        setBusy(null);
      }
    },
    [attempt.id, busy, t.error],
  );

  // Kết thúc vòng 2: API chấm bài nộp tốt nhất; bài nộp cuối còn đang chấm thì API trả 409, hỏi lại vài lần.
  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    setBusy("FINISH");
    for (let step = 0; step < 30; step++) {
      try {
        onChange(await finishCode(attempt.id, source.current));
        return;
      } catch (cause) {
        if (!(cause instanceof ApiError && cause.status === 409)) break;
        setNote(t.grading);
        await new Promise((resolve) => window.setTimeout(resolve, 2_000));
      }
    }
    finishing.current = false;
    setBusy(null);
  }, [attempt.id, onChange, t.grading]);

  // Hết 25 phút: tự kết thúc.
  useEffect(() => {
    if (left > 0 || !attempt.code?.deadline) return;
    const timer = window.setTimeout(() => void finish(), 0);
    return () => window.clearTimeout(timer);
  }, [left, attempt.code?.deadline, finish]);

  const onEdit = (value: string) => {
    onInsert(insertedChars(source.current, value));
    source.current = value;
  };
  const blockPaste = (event: ClipboardEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onPaste();
    setNote(t.pasteBlocked);
  };

  const result = run?.result;
  // Cao đúng phần còn lại dưới thanh trên (56px): editor cuộn bên trong, thanh Chạy / Nộp luôn thấy được.
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-2.5 sm:px-6">
        <Code2 className="size-4 text-primary" aria-hidden />
        <span className="min-w-0 truncate text-ui font-semibold text-foreground">{exercise?.title ?? t.roundTwo}</span>
        <span className={cn("ml-auto shrink-0 text-subhead font-bold tabular-nums", left <= 120 ? "text-destructive" : "text-foreground")}>{formatClock(Math.max(0, left))}</span>
      </div>
      <div className="flex border-b border-border lg:hidden" role="tablist">
        {(["problem", "code"] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={cn("flex-1 py-2.5 text-ui font-semibold", tab === key ? "border-b-2 border-primary text-foreground" : "text-muted-foreground")}>
            {key === "problem" ? t.problem : t.code}
          </button>
        ))}
      </div>
      {!exercise ? (
        <p className="m-auto flex items-center gap-2 p-6 text-ui text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {note ?? t.loading}
        </p>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section className={cn("min-w-0 overflow-y-auto border-border p-5 select-none sm:p-6 lg:block lg:border-r", tab === "problem" ? "block" : "hidden")} onCopy={(event) => event.preventDefault()} onContextMenu={(event) => event.preventDefault()}>
            <p className="text-meta text-muted-foreground">{t.roundTwoIntro(25)}</p>
            <StatementView markdown={exercise.statement} className="mt-4" />
          </section>
          <section className={cn("min-h-0 min-w-0 flex-col lg:flex", tab === "code" ? "flex" : "hidden")}>
            <div className="min-h-0 flex-1 overflow-auto" onPasteCapture={blockPaste} onDropCapture={(event) => event.preventDefault()}>
              <JavaEditor initialValue={exercise.starter} onChange={onEdit} onRun={() => void execute("RUN")} diagnostics={result && !result.compiled ? result.diagnostics : []} label={t.code} fill completions={null} />
            </div>
            <div className="border-t border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={() => void execute("RUN")} disabled={Boolean(busy) || left <= 0}>
                  {busy === "RUN" ? <Loader2 className="animate-spin" /> : <Play />}
                  {t.run}
                </Button>
                <Button variant="outline" onClick={() => void execute("SUBMIT")} disabled={Boolean(busy) || left <= 0}>
                  {busy === "SUBMIT" ? <Loader2 className="animate-spin" /> : <Send />}
                  {t.submitCode}
                </Button>
                <Button className="ml-auto" onClick={() => void finish()} disabled={busy === "FINISH"}>
                  {busy === "FINISH" ? <Loader2 className="animate-spin" /> : <Check />}
                  {t.finishCode}
                </Button>
              </div>
              <p className="mt-3 min-h-5 text-meta text-muted-foreground" aria-live="polite">
                {busy === "RUN" || busy === "SUBMIT" ? t.running : result ? (result.compiled ? t.passed(result.passed, result.total) : t.compileError) : note}
              </p>
              {note && result && <p className="text-meta text-muted-foreground">{note}</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

// --- chống gian lận ---------------------------------------------------------------------------------------------

// Đếm rời phòng thi (blur cửa sổ / ẩn tab; hai sự kiện liền nhau trong 1 giây tính một lần), thoát toàn màn hình, lần dán
// bị chặn và lần chèn code lớn nhất; gửi tổng cho API mỗi khi đổi (API chỉ giữ số lớn nhất).
function useAntiCheat(id: string | null) {
  const [signals, setSignals] = useState<Signals>({ focusLosses: 0, fullscreenExits: 0, pasteAttempts: 0, maxInsert: 0 });
  const [warning, setWarning] = useState(0);
  const lastLoss = useRef(0);
  const sent = useRef("");

  useEffect(() => {
    if (!id) return;
    const lose = () => {
      const at = Date.now();
      if (at - lastLoss.current < 1_000) return;
      lastLoss.current = at;
      setSignals((value) => ({ ...value, focusLosses: value.focusLosses + 1 }));
      setWarning((value) => value + 1);
    };
    const onVisibility = () => document.visibilityState === "hidden" && lose();
    const onFullscreen = () => {
      if (!document.fullscreenElement) setSignals((value) => ({ ...value, fullscreenExits: value.fullscreenExits + 1 }));
    };
    window.addEventListener("blur", lose);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("blur", lose);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [id]);

  useEffect(() => {
    const key = JSON.stringify(signals);
    if (!id || key === sent.current || key === JSON.stringify({ focusLosses: 0, fullscreenExits: 0, pasteAttempts: 0, maxInsert: 0 })) return;
    sent.current = key;
    void sendSignals(id, signals).catch(() => undefined);
  }, [id, signals]);

  return {
    ...signals,
    warning,
    dismiss: () => setWarning(0),
    recordPaste: () => setSignals((value) => ({ ...value, pasteAttempts: value.pasteAttempts + 1 })),
    recordInsert: (chars: number) => setSignals((value) => (chars > value.maxInsert ? { ...value, maxInsert: chars } : value)),
  };
}

function FocusWarning({ locale, count, onClose }: { locale: Locale; count: number; onClose: () => void }) {
  const t = levelTestStrings(locale);
  return (
    <div role="alert" className={cn("flex items-start gap-3 border-b px-4 py-3 sm:px-6", count >= FOCUS_LIMIT ? "border-destructive/40 bg-destructive/10" : "border-warning/40 bg-warning-bg")}>
      <AlertTriangle className={cn("mt-0.5 size-4 shrink-0", count >= FOCUS_LIMIT ? "text-destructive" : "text-warning")} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-ui font-semibold text-foreground">{t.warningTitle}</p>
        <p className="text-meta text-muted-foreground">{t.warning(count, FOCUS_LIMIT)}</p>
      </div>
      <Button size="sm" variant="outline" onClick={onClose}>
        {t.backToExam}
      </Button>
    </div>
  );
}

function FullscreenButton({ label }: { label: string }) {
  const [isFull, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (isFull) return null;
  return (
    <Button variant="outline" size="sm" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}>
      <Expand />
      <span className="max-sm:sr-only">{label}</span>
    </Button>
  );
}

// Giờ hiện tại, cập nhật mỗi `everyMs` (đồng hồ đếm ngược).
function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}
