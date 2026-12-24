"use client";

import { Check, CircleAlert, Clock, Eye, KeyRound, Lightbulb, LoaderCircle, LockKeyhole, Play, RotateCcw, Send, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { refreshOnboarding } from "@/features/activation/use-onboarding";
import { ApiError } from "@/features/api/client";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { TrialLine } from "@/features/pro/trial-note";
import { upsellStrings } from "@/features/pro/upsell-strings";
import { markSolved, saveCode } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fetchExercise, fetchRun, fetchSolution, isFinished, isLockedExercise, startRun, type CodeExercise as Exercise, type CodeTrial, type Diagnostic, type ExerciseProgress, type GradedRun, type GradedTest, type Run, type RunMode, type TestNotes } from "./api";
import type { JavaEditorHandle } from "./java-editor";
import { pollDelay } from "./poll";
import { InlineText, StatementView } from "./statement-view";
import { codeStrings, verdictLabel } from "./strings";
import { WhyWrong } from "./workspace/parts";
import "./coderun.css";

// CodeMirror chỉ tải khi trang có bài chạy được, sau khi khung đã hiện.
const JavaEditor = dynamic(() => import("./java-editor").then((module) => module.JavaEditor), {
  ssr: false,
  loading: () => <div className="min-h-[18rem] bg-card" aria-hidden="true" />,
});

type Notice = { tone: "info" | "error"; text: string } | null;
type Loaded = Exercise | null | "missing" | "error";

// Tải phần công khai của bài từ API (kèm tiến độ của thành viên). 404 = bài không có bản chạy được.
export function useExercise(slug: string, locale: Locale) {
  const [exercise, setExercise] = useState<Loaded>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    fetchExercise(slug, locale)
      .then((loaded) => alive && setExercise(loaded))
      .catch((error: unknown) => alive && setExercise(error instanceof ApiError && error.status === 404 ? "missing" : "error"));
    return () => {
      alive = false;
    };
  }, [slug, locale, attempt]);
  const retry = useCallback(() => (setExercise(null), setAttempt((value) => value + 1)), []);
  return { exercise, retry };
}

// Khối "Viết code và chạy" trên trang lab MiniWallet: đề, ví dụ, editor, kết quả, gợi ý, lời giải (một cột).
// Bài chưa có bản chạy được (API trả 404) thì không vẽ gì. Code đang viết lưu vào kho tiến độ (đồng bộ theo tài khoản).
export function CodeExercise({ locale, slug }: { locale: Locale; slug: string }) {
  const text = codeStrings(locale);
  const { exercise, retry } = useExercise(slug, locale);
  if (exercise === "missing") return null;
  return (
    <section className="mt-10" aria-labelledby="code-heading">
      <h2 id="code-heading" className="text-subhead text-foreground">
        {text.heading}
      </h2>
      {exercise === null && <LoadingFrame label={text.loading} />}
      {exercise === "error" && <LoadError text={text.unavailable} retry={text.retry} onRetry={retry} />}
      {exercise && typeof exercise === "object" && (isLockedExercise(exercise) ? <ProLockPanel locale={locale} variant="runner" proOnly /> : <LabWorkbench locale={locale} exercise={exercise} />)}
    </section>
  );
}

function LabWorkbench({ locale, exercise }: { locale: Locale; exercise: Exercise }) {
  const text = codeStrings(locale);
  const editor = useRef<JavaEditorHandle>(null);
  const bench = useWorkbench(locale, exercise, editor);
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-item text-foreground">{exercise.title}</p>
        {bench.solved && <SolvedMark label={text.solved} />}
      </div>
      <p className="mt-1 text-desc text-muted-foreground">
        {text.lead(exercise.examples.length, exercise.hiddenTests)} {text.limits(exercise.timeLimitMs, exercise.memoryMb)}.
      </p>
      <StatementView markdown={exercise.statement} className="mt-4" />
      <Examples locale={locale} exercise={exercise} className="mt-5" />
      <EditorWindow locale={locale} exercise={exercise} bench={bench} editor={editor} className="mt-5" />
      <RunResults locale={locale} bench={bench} editor={editor} />
      <Hints locale={locale} slug={exercise.slug} hints={exercise.hints} className="mt-8" />
      <SolutionPanel locale={locale} slug={exercise.slug} progress={bench.progress} className="mt-8" />
    </div>
  );
}

export type Bench = ReturnType<typeof useWorkbench>;

// Trạng thái của một lần làm bài: code (nháp lưu ở kho tiến độ), lần chạy đang theo dõi, thông báo, tiến độ từ API.
// onFinished: gọi khi một lần chạy kết thúc (kể cả lỗi), để màn làm bài ghi lịch sử "Bài nộp".
export function useWorkbench(locale: Locale, exercise: Exercise, editor: RefObject<JavaEditorHandle | null>, onFinished?: (outcome: { mode: RunMode; run: Run | null; error: string | null }) => void) {
  const text = codeStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const saved = store.code?.[exercise.slug]?.source;
  const [progress, setProgress] = useState<ExerciseProgress>(exercise.progress);
  const solved = progress.solved || exercise.solved || Boolean(isHydrated && store.solved?.[exercise.slug]);
  const [source, setSource] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<RunMode | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const alive = useRef(true);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });
  // Bài pro chạy được khi có Pro hoặc còn lượt dùng thử hôm nay (API trả 403 pro_required khi hết); đọc đề, viết code
  // và lưu nháp thì ai cũng được. Lần chạy đầu bằng lượt thử mở bài cho cả ngày: ghi lại để dòng "còn N lượt" đúng ngay.
  const [canRun, setCanRun] = useState(exercise.canRun);
  const [trial, setTrial] = useState<CodeTrial | null>(exercise.trial ?? null);

  // Code ban đầu: bản đã lưu (sau khi đọc kho tiến độ), không thì code mẫu.
  if (source === null && isHydrated) setSource(saved ?? exercise.starter);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (source === null) return;
    const timer = window.setTimeout(() => saveCode(exercise.slug, source), 800);
    return () => window.clearTimeout(timer);
  }, [exercise.slug, source]);

  const execute = useCallback(
    async (mode: RunMode) => {
      if (busy || source === null) return;
      setBusy(mode);
      setNotice(null);
      saveCode(exercise.slug, source);
      try {
        let current = await startRun(exercise.slug, mode, source);
        setRun(current);
        setTrial((value) => (value && !value.unlocked ? { ...value, unlocked: true, used: value.used + 1, remaining: Math.max(0, value.remaining - 1) } : value));
        for (let attempt = 0; !isFinished(current) && alive.current; attempt++) {
          await new Promise((resolve) => window.setTimeout(resolve, pollDelay(attempt)));
          current = await fetchRun(current.id);
          if (alive.current) setRun(current);
        }
        if (current.status === "FAILED") setNotice({ tone: "error", text: text.failed });
        if (alive.current) finished.current?.({ mode, run: current, error: current.status === "FAILED" ? text.failed : null });
        if (current.mode === "SUBMIT" && current.result?.accepted) markSolved(exercise.slug);
        // Chạy ví dụ là bước (b) của danh sách "Bắt đầu": hỏi lại API (nơi đánh dấu từ bảng tiến độ thật).
        if (current.mode === "RUN" && current.status === "DONE") refreshOnboarding();
        // Lần nộp đã chấm thì tiến độ (số lần chưa đạt, lời giải mở chưa) đổi: hỏi lại API, nơi quyết định.
        if (current.mode === "SUBMIT" && current.result) {
          const fresh = await fetchExercise(exercise.slug, locale).catch(() => null);
          if (fresh && alive.current) setProgress(fresh.progress);
        }
      } catch (error) {
        // Hết lượt dùng thử Pro hôm nay (hoặc Pro vừa hết hạn): thay nút chạy bằng bảng mời Pro.
        if (error instanceof ApiError && error.code === "pro_required") {
          setCanRun(false);
          setTrial((value) => (value ? { ...value, remaining: 0 } : value));
          return;
        }
        const seconds = error instanceof ApiError ? (error.retryAfter ?? 10) : 0;
        const message = error instanceof ApiError && error.status === 429 ? text.rateLimited(seconds) : error instanceof ApiError && error.status === 503 ? text.offline : error instanceof Error ? error.message : text.failed;
        setNotice({ tone: error instanceof ApiError && error.status === 429 ? "info" : "error", text: message });
        if (alive.current) finished.current?.({ mode, run: null, error: message });
      } finally {
        if (alive.current) setBusy(null);
      }
    },
    [busy, exercise.slug, locale, source, text],
  );

  const reset = () => {
    if (!window.confirm(text.resetConfirm)) return;
    editor.current?.setValue(exercise.starter);
  };

  const diagnostics = useMemo<Diagnostic[]>(() => (run?.result && !run.result.compiled ? run.result.diagnostics : []), [run]);
  return { source, setSource, run, busy, notice, execute, reset, diagnostics, canRun, trial, solved, progress };
}

// "Còn N lượt dùng thử Pro hôm nay" dưới nút chạy của bài pro (thành viên chưa Pro).
export function CodeTrialNote({ locale, trial, className }: { locale: Locale; trial: CodeTrial; className?: string }) {
  const text = upsellStrings(locale);
  return <TrialLine locale={locale} text={`${trial.unlocked ? text.unlockedToday : text.trialNote.code} ${text.remaining(trial.remaining)}.`} className={className} />;
}

export function SolvedMark({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-meta font-semibold text-success">
      <Check className="size-3.5" strokeWidth={3} />
      {label}
    </span>
  );
}

function LoadingFrame({ label }: { label: string }) {
  // Khung chờ đúng chỗ của đề + editor (18rem), để phần dưới không bị đẩy khi bài tải xong.
  return (
    <div className="mt-3 flex flex-col gap-3" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-[18rem] w-full" />
    </div>
  );
}

export function LoadError({ text, retry, onRetry }: { text: string; retry: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 px-4 py-3">
      <p className="text-desc text-destructive">{text}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCcw />
        {retry}
      </Button>
    </div>
  );
}

function Examples({ locale, exercise, stacked, className }: { locale: Locale; exercise: Exercise; stacked?: boolean; className?: string }) {
  const text = codeStrings(locale);
  return (
    <div className={cn("grid gap-px overflow-clip rounded-2xl border border-border bg-border", exercise.examples.length > 1 && !stacked && "sm:grid-cols-2", className)} aria-label={text.examplesTitle}>
      {exercise.examples.map((example, index) => (
        <div key={index} className="min-w-0 bg-card">
          <p className="border-b border-border px-3 py-1.5 text-label text-muted-foreground">{text.example(index + 1)}</p>
          <div className="grid grid-cols-2 divide-x divide-border">
            <IoBlock label={text.input} value={example.input} empty={text.empty} />
            <IoBlock label={text.expected} value={example.output} empty={text.empty} />
          </div>
        </div>
      ))}
    </div>
  );
}

function EditorWindow({ locale, exercise, bench, editor, className }: { locale: Locale; exercise: Exercise; bench: Bench; editor: RefObject<JavaEditorHandle | null>; className?: string }) {
  const text = codeStrings(locale);
  const { busy, source, canRun, execute } = bench;
  const pending = bench.run && !isFinished(bench.run) ? bench.run : null;
  return (
    <div className={cn("overflow-clip rounded-2xl border border-border bg-card shadow-card", className)}>
      <div className="flex h-[2.375rem] items-center gap-3 border-b border-border bg-muted pr-1.5 pl-3.5">
        <span className="flex gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-[#ff5f57]" />
          <span className="size-2.5 rounded-full bg-[#febc2e]" />
          <span className="size-2.5 rounded-full bg-[#28c840]" />
        </span>
        <span className="font-mono text-meta text-muted-foreground">Main.java</span>
        <span className="flex-1" />
        <Button type="button" variant="ghost" size="sm" onClick={bench.reset} disabled={busy !== null || source === null}>
          <RotateCcw />
          {text.reset}
        </Button>
      </div>
      {source === null ? (
        <div className="min-h-[18rem]" aria-hidden="true" />
      ) : (
        <JavaEditor ref={editor} initialValue={source} onChange={bench.setSource} onRun={() => canRun && void execute("RUN")} diagnostics={bench.diagnostics} label={`${exercise.title}: Main.java`} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5">
        <span className="hidden text-meta text-muted-foreground sm:inline">{text.shortcut}</span>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="outline" onClick={() => void execute("RUN")} disabled={!canRun || busy !== null || source === null} aria-busy={busy === "RUN"}>
            {busy === "RUN" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Play />}
            {text.run}
          </Button>
          <Button type="button" onClick={() => void execute("SUBMIT")} disabled={!canRun || busy !== null || source === null} aria-busy={busy === "SUBMIT"}>
            {busy === "SUBMIT" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}
            {text.submit}
          </Button>
        </div>
      </div>
      {!canRun && (
        <div className="border-t border-border p-3">
          <ProLockPanel locale={locale} variant="runner" proOnly={exercise.access === "pro_only"} />
        </div>
      )}
      {canRun && bench.trial && (
        <div className="border-t border-border p-3">
          <CodeTrialNote locale={locale} trial={bench.trial} />
        </div>
      )}
      <div aria-live="polite">
        {pending && (
          <div className="border-t border-border">
            <div className="coderun-progress h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <span />
            </div>
            <p className="flex items-center gap-2 px-3 py-2.5 text-ui text-muted-foreground">
              <Clock className="size-4" />
              {pending.status === "QUEUED" ? text.queued(pending.queuePosition) : text.running}
            </p>
          </div>
        )}
        {bench.notice && (
          <p role={bench.notice.tone === "error" ? "alert" : "status"} className={cn("border-t border-border px-3 py-2.5 text-ui", bench.notice.tone === "error" ? "bg-destructive/5 text-destructive" : "bg-warning-bg text-warning")}>
            {bench.notice.text}
          </p>
        )}
      </div>
    </div>
  );
}

function RunResults({ locale, bench, editor }: { locale: Locale; bench: Bench; editor: RefObject<JavaEditorHandle | null> }) {
  const run = bench.run;
  if (!run?.result) return null;
  return <Results locale={locale} result={run.result} notes={run.notes} mode={run.mode} onLine={(line) => editor.current?.focusLine(line)} />;
}

// Gợi ý mở từng cái một, theo thứ tự; số gợi ý đã mở nhớ theo trình duyệt (tiện, không bắt buộc).
export function Hints({ locale, slug, hints, className }: { locale: Locale; slug: string; hints: string[]; className?: string }) {
  const text = codeStrings(locale);
  const key = `sr-hints:${slug}`;
  // Khối này chỉ dựng ở trình duyệt (bài tải từ API sau khi trang hiện), nên đọc localStorage ngay lúc khởi tạo.
  const [shown, setShown] = useState(() => {
    try {
      const value = Number(window.localStorage.getItem(key));
      return Number.isInteger(value) && value > 0 ? Math.min(value, hints.length) : 0;
    } catch {
      return 0; // Trình duyệt chặn localStorage: gợi ý vẫn mở được, chỉ không nhớ.
    }
  });
  if (!hints.length) return null;
  const reveal = () => {
    const next = Math.min(shown + 1, hints.length);
    setShown(next);
    try {
      window.localStorage.setItem(key, String(next));
    } catch {
      // như trên
    }
  };
  return (
    <section className={className} aria-labelledby={`hints-${slug}`}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`hints-${slug}`} className="text-subhead text-foreground">
          {text.hintsTitle}
        </h2>
        <span className="text-meta text-muted-foreground tabular-nums">{text.hintsCount(shown, hints.length)}</span>
      </div>
      <ol className="mt-3 border-t border-border" aria-live="polite">
        {hints.slice(0, shown).map((hint, index) => (
          <li key={index} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-1 border-b border-border py-3 text-ui text-foreground">
            <Lightbulb className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
            <p>
              <span className="sr-only">{text.hint(index + 1)}: </span>
              <InlineText text={hint} />
            </p>
          </li>
        ))}
      </ol>
      {shown < hints.length && (
        <Button type="button" variant="outline" className="mt-3" onClick={reveal}>
          <Lightbulb />
          {shown === 0 ? text.showHint : text.nextHint(shown + 1, hints.length)}
        </Button>
      )}
    </section>
  );
}

// Lời giải: API chỉ trả khi đã giải xong hoặc đã nộp chưa đạt đủ số lần (403 solution_locked nếu chưa); ở đây chỉ hiện
// bộ đếm và nút xem. Lời giải không bao giờ có trong phần đề tải về.
export function SolutionPanel({ locale, slug, progress, className }: { locale: Locale; slug: string; progress: ExerciseProgress; className?: string }) {
  const text = codeStrings(locale);
  const [solution, setSolution] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const need = progress.failedSubmitsToUnlock;
  const failed = Math.min(progress.failedSubmits, need);
  const open = async () => {
    if (state === "loading") return;
    setState("loading");
    try {
      const loaded = await fetchSolution(slug);
      setSolution(loaded.source);
      setState("idle");
    } catch {
      setState("error");
    }
  };
  return (
    <section className={className} aria-labelledby={`solution-${slug}`}>
      <h2 id={`solution-${slug}`} className="text-subhead text-foreground">
        {text.solutionTitle}
      </h2>
      {!progress.solutionUnlocked ? (
        <div className="mt-3 flex items-start gap-3 border-y border-border py-3">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-ui text-foreground">{text.solutionLocked(need)}</p>
            <p className="mt-2 flex items-center gap-2 text-meta text-muted-foreground tabular-nums">
              <span className="flex gap-1" aria-hidden="true">
                {Array.from({ length: need }, (_, index) => (
                  <span key={index} className={cn("size-2.5 rounded-full border", index < failed ? "border-primary bg-primary" : "border-border-strong")} />
                ))}
              </span>
              {text.failedSubmits(failed, need)}
            </p>
          </div>
        </div>
      ) : solution === null ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-border py-3">
          <KeyRound className="size-4 text-success" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-ui text-foreground">{progress.solved ? text.solutionOpenSolved : text.solutionOpenTried}</p>
          <Button type="button" variant="outline" onClick={() => void open()} disabled={state === "loading"} aria-busy={state === "loading"}>
            {state === "loading" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Eye />}
            {text.showSolution}
          </Button>
          {state === "error" && (
            <p role="alert" className="w-full text-desc text-destructive">
              {text.solutionError}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3 overflow-clip rounded-2xl border border-border bg-card">
          <div className="flex h-[2.375rem] items-center gap-3 border-b border-border bg-muted px-3.5">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-border-strong" />
              <span className="size-2.5 rounded-full bg-border-strong" />
              <span className="size-2.5 rounded-full bg-border-strong" />
            </span>
            <span className="font-mono text-meta text-muted-foreground">solution/Main.java</span>
          </div>
          <pre className="max-h-[32rem] overflow-auto px-4 py-3 font-mono text-desc whitespace-pre text-foreground">{solution}</pre>
        </div>
      )}
    </section>
  );
}

function IoBlock({ label, value, empty }: { label: string; value: string | null; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="px-3 pt-2 text-meta text-muted-foreground">{label}</p>
      <pre className="max-h-48 overflow-auto px-3 pt-1 pb-2.5 font-mono text-desc whitespace-pre text-foreground">{value ? value : <span className="text-muted-foreground">{empty}</span>}</pre>
    </div>
  );
}

function Results({ locale, result, notes, mode, onLine }: { locale: Locale; result: GradedRun; notes?: TestNotes | null; mode: RunMode; onLine: (line: number) => void }) {
  const text = codeStrings(locale);
  let examples = 0;
  let hidden = 0;
  return (
    <section className="mt-5 overflow-clip rounded-2xl border border-border bg-card" aria-labelledby="code-results">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <h3 id="code-results" className="text-label text-muted-foreground">
          {text.results}
        </h3>
        {result.compiled ? (
          <p className={cn("text-ui font-semibold", result.accepted ? "text-success" : "text-foreground")}>{result.accepted && mode === "SUBMIT" ? text.accepted : text.passed(result.passed, result.total)}</p>
        ) : (
          <p className="text-ui font-semibold text-destructive">{text.compileError}</p>
        )}
      </div>
      {!result.compiled && (
        <div className="px-3 py-3">
          {result.diagnostics.length > 0 && (
            <ul className="divide-y divide-border border-y border-border">
              {result.diagnostics.map((item, index) => (
                <li key={index}>
                  <button type="button" onClick={() => onLine(item.line)} className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)] gap-2 py-2 text-left text-ui hover:bg-item-hover">
                    <span className="font-semibold text-destructive tabular-nums">{text.line(item.line)}</span>
                    <span className="text-foreground">{item.message}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-muted px-3 py-2 font-mono text-meta whitespace-pre text-foreground">{result.compileOutput}</pre>
        </div>
      )}
      {result.compiled && (
        <ol className="divide-y divide-border">
          {result.tests.map((test) => (
            <TestRow key={test.index} locale={locale} test={test} note={notes?.[test.index]?.[locale]} name={test.hidden ? text.hidden(++hidden) : text.example(++examples)} />
          ))}
        </ol>
      )}
    </section>
  );
}

function TestRow({ locale, test, note, name }: { locale: Locale; test: GradedTest; note?: string; name: string }) {
  const text = codeStrings(locale);
  const passed = test.verdict === "PASSED";
  const notRun = test.verdict === "NOT_RUN";
  const details = !test.hidden && !passed && !notRun;
  const head = (
    <>
      <span className={cn("flex size-5 items-center justify-center", passed ? "text-success" : notRun ? "text-muted-foreground" : "text-destructive")} aria-hidden="true">
        {passed ? <Check className="size-4" strokeWidth={3} /> : notRun ? <CircleAlert className="size-4" /> : <X className="size-4" strokeWidth={3} />}
      </span>
      <span className="text-ui font-medium text-foreground">{name}</span>
      <span className={cn("text-ui", passed ? "text-success" : notRun ? "text-muted-foreground" : "text-destructive")}>{verdictLabel(locale, test.verdict)}</span>
      {!notRun && (
        <span className="ml-auto flex gap-3 text-meta text-muted-foreground tabular-nums">
          <span>{test.timeMs} ms</span>
          {test.memoryKb > 0 && <span>{Math.max(1, Math.round(test.memoryKb / 1024))} MB</span>}
        </span>
      )}
    </>
  );
  if (!details)
    return (
      <li className="px-3 py-2.5">
        <div className="flex items-center gap-2.5">{head}</div>
        {note && <WhyWrong className="mt-2" title={text.hiddenNote} why={note} />}
      </li>
    );
  return (
    <li>
      <details className="group" open>
        <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 hover:bg-item-hover">{head}</summary>
        <div className="grid border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-border">
          <IoBlock label={text.input} value={test.input} empty={text.empty} />
          <IoBlock label={text.expected} value={test.expected} empty={text.empty} />
          <IoBlock label={text.actual} value={test.stdout} empty={text.empty} />
        </div>
        {test.stderr && (
          <div className="border-t border-border">
            <IoBlock label={text.stderr} value={test.stderr} empty={text.empty} />
          </div>
        )}
      </details>
    </li>
  );
}

