"use client";

import { Check, CircleAlert, Clock, LoaderCircle, Play, RotateCcw, Send, X } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/features/api/client";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { markSolved, saveCode } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fetchExercise, fetchRun, isFinished, startRun, type CodeExercise as Exercise, type Diagnostic, type GradedRun, type GradedTest, type Run, type RunMode } from "./api";
import type { JavaEditorHandle } from "./java-editor";
import { pollDelay } from "./poll";
import { parseStatement, type Block, type Inline } from "./statement";
import { codeStrings, verdictLabel } from "./strings";
import "./coderun.css";

// CodeMirror chỉ tải khi trang có bài chạy được, sau khi khung đã hiện.
const JavaEditor = dynamic(() => import("./java-editor").then((module) => module.JavaEditor), {
  ssr: false,
  loading: () => <div className="min-h-[18rem] bg-card" aria-hidden="true" />,
});

type Notice = { tone: "info" | "error"; text: string } | null;

// Khối "Viết code và chạy" trên trang bài tập: đề, ví dụ, editor, Chạy ví dụ / Nộp bài, kết quả từng test.
// Bài chưa có bản chạy được (API trả 404) thì không vẽ gì. Code đang viết lưu vào kho tiến độ (đồng bộ theo tài khoản).
export function CodeExercise({ locale, slug }: { locale: Locale; slug: string }) {
  const text = codeStrings(locale);
  const [exercise, setExercise] = useState<Exercise | null | "missing" | "error">(null);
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

  if (exercise === "missing") return null;
  return (
    <section className="mt-10" aria-labelledby="code-heading">
      <h2 id="code-heading" className="text-subhead text-foreground">
        {text.heading}
      </h2>
      {exercise === null && (
        // Khung chờ đúng chỗ của đề + editor (18rem), để phần dưới không bị đẩy khi bài tải xong.
        <div className="mt-3 flex flex-col gap-3" role="status" aria-busy="true">
          <span className="sr-only">{text.loading}</span>
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-[18rem] w-full" />
        </div>
      )}
      {exercise === "error" && (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 bg-destructive/10 px-4 py-3">
          <p className="text-desc text-destructive">{text.unavailable}</p>
          <Button variant="outline" size="sm" onClick={() => (setExercise(null), setAttempt((value) => value + 1))}>
            <RotateCcw />
            {text.retry}
          </Button>
        </div>
      )}
      {exercise && typeof exercise === "object" && <Workbench locale={locale} exercise={exercise} />}
    </section>
  );
}

function Workbench({ locale, exercise }: { locale: Locale; exercise: Exercise }) {
  const text = codeStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const editor = useRef<JavaEditorHandle>(null);
  const saved = store.code?.[exercise.slug]?.source;
  const solved = exercise.solved || Boolean(isHydrated && store.solved?.[exercise.slug]);
  const [source, setSource] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState<RunMode | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const alive = useRef(true);
  // Chạy / nộp bài là phần của Pro (API trả 403 pro_required); đọc đề, viết code và lưu nháp thì ai cũng được.
  const { user } = useCurrentUser();
  const canRun = isProUser(user);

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
        for (let attempt = 0; !isFinished(current) && alive.current; attempt++) {
          await new Promise((resolve) => window.setTimeout(resolve, pollDelay(attempt)));
          current = await fetchRun(current.id);
          if (alive.current) setRun(current);
        }
        if (current.status === "FAILED") setNotice({ tone: "error", text: text.failed });
        if (current.mode === "SUBMIT" && current.result?.accepted) markSolved(exercise.slug);
      } catch (error) {
        const seconds = error instanceof ApiError ? retryAfter(error) : 0;
        if (error instanceof ApiError && error.status === 429) setNotice({ tone: "info", text: text.rateLimited(seconds) });
        else if (error instanceof ApiError && error.status === 503) setNotice({ tone: "error", text: text.offline });
        else setNotice({ tone: "error", text: error instanceof Error ? error.message : text.failed });
      } finally {
        if (alive.current) setBusy(null);
      }
    },
    [busy, exercise.slug, source, text],
  );

  const reset = () => {
    if (!window.confirm(text.resetConfirm)) return;
    editor.current?.setValue(exercise.starter);
  };

  const diagnostics = useMemo<Diagnostic[]>(() => (run?.result && !run.result.compiled ? run.result.diagnostics : []), [run]);
  const blocks = useMemo(() => parseStatement(exercise.statement), [exercise.statement]);
  const pending = run && !isFinished(run) ? run : null;

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-item text-foreground">{exercise.title}</p>
        {solved && (
          <span className="inline-flex items-center gap-1 text-meta font-semibold text-success">
            <Check className="size-3.5" strokeWidth={3} />
            {text.solved}
          </span>
        )}
      </div>
      <p className="mt-1 text-desc text-muted-foreground">
        {text.lead(exercise.examples.length, exercise.hiddenTests)} {text.limits(exercise.timeLimitMs, exercise.memoryMb)}.
      </p>

      <div className="coderun-statement mt-4 space-y-3 text-lead text-foreground/90">
        {blocks.map((block, index) => (
          <StatementBlock key={index} block={block} />
        ))}
      </div>

      <div className="mt-5 grid gap-px border border-border bg-border sm:grid-cols-2" aria-label={text.examplesTitle}>
        {exercise.examples.map((example, index) => (
          <div key={index} className="bg-card">
            <p className="border-b border-border px-3 py-1.5 text-label text-muted-foreground">{text.example(index + 1)}</p>
            <div className="grid grid-cols-2 divide-x divide-border">
              <IoBlock label={text.input} value={example.input} empty={text.empty} />
              <IoBlock label={text.expected} value={example.output} empty={text.empty} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 border border-border bg-card">
        <div className="flex h-[2.375rem] items-center gap-3 border-b border-border bg-muted pr-1.5 pl-3.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-[#ff5f57]" />
            <span className="size-2.5 rounded-full bg-[#febc2e]" />
            <span className="size-2.5 rounded-full bg-[#28c840]" />
          </span>
          <span className="font-mono text-meta text-muted-foreground">Main.java</span>
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={busy !== null || source === null}>
            <RotateCcw />
            {text.reset}
          </Button>
        </div>
        {source === null ? (
          <div className="min-h-[18rem]" aria-hidden="true" />
        ) : (
          <JavaEditor ref={editor} initialValue={source} onChange={setSource} onRun={() => canRun && void execute("RUN")} diagnostics={diagnostics} label={`${exercise.title}: Main.java`} />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5">
          <span className="hidden text-meta text-muted-foreground sm:inline">{text.shortcut}</span>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" onClick={() => void execute("RUN")} disabled={!canRun || busy !== null || source === null}>
              {busy === "RUN" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Play />}
              {text.run}
            </Button>
            <Button type="button" onClick={() => void execute("SUBMIT")} disabled={!canRun || busy !== null || source === null}>
              {busy === "SUBMIT" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}
              {text.submit}
            </Button>
          </div>
        </div>
        {!canRun && (
          <div className="border-t border-border p-3">
            <ProLockPanel locale={locale} variant="runner" />
          </div>
        )}
        <div aria-live="polite">
          {pending && (
            <div className="border-t border-border">
              <div className="coderun-progress h-0.5 overflow-hidden bg-muted" aria-hidden="true">
                <span />
              </div>
              <p className="flex items-center gap-2 px-3 py-2.5 text-ui text-muted-foreground">
                <Clock className="size-4" />
                {pending.status === "QUEUED" ? text.queued(pending.queuePosition) : text.running}
              </p>
            </div>
          )}
          {notice && <p role={notice.tone === "error" ? "alert" : "status"} className={cn("border-t border-border px-3 py-2.5 text-ui", notice.tone === "error" ? "bg-destructive/5 text-destructive" : "bg-warning-bg text-warning")}>{notice.text}</p>}
        </div>
      </div>

      {run?.result && <Results locale={locale} result={run.result} mode={run.mode} onLine={(line) => editor.current?.focusLine(line)} />}
    </div>
  );
}

function retryAfter(error: ApiError) {
  return error.retryAfter ?? 10;
}

function IoBlock({ label, value, empty }: { label: string; value: string | null; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="px-3 pt-2 text-meta text-muted-foreground">{label}</p>
      <pre className="max-h-48 overflow-auto px-3 pt-1 pb-2.5 font-mono text-desc whitespace-pre text-foreground">{value ? value : <span className="text-muted-foreground">{empty}</span>}</pre>
    </div>
  );
}

function Results({ locale, result, mode, onLine }: { locale: Locale; result: GradedRun; mode: RunMode; onLine: (line: number) => void }) {
  const text = codeStrings(locale);
  let examples = 0;
  let hidden = 0;
  return (
    <section className="mt-5 border border-border bg-card" aria-labelledby="code-results">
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
          <pre className="mt-3 max-h-64 overflow-auto bg-muted px-3 py-2 font-mono text-meta whitespace-pre text-foreground">{result.compileOutput}</pre>
        </div>
      )}
      {result.compiled && (
        <ol className="divide-y divide-border">
          {result.tests.map((test) => (
            <TestRow key={test.index} locale={locale} test={test} name={test.hidden ? text.hidden(++hidden) : text.example(++examples)} />
          ))}
        </ol>
      )}
    </section>
  );
}

function TestRow({ locale, test, name }: { locale: Locale; test: GradedTest; name: string }) {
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
  if (!details) return <li className="flex items-center gap-2.5 px-3 py-2.5">{head}</li>;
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

function StatementBlock({ block }: { block: Block }) {
  if (block.kind === "p") return <p>{inlines(block.inlines)}</p>;
  if (block.kind === "ul")
    return (
      <ul className="list-disc space-y-1 pl-5">
        {block.items.map((item, index) => (
          <li key={index}>{inlines(item)}</li>
        ))}
      </ul>
    );
  return (
    <table className="w-full border-y border-border text-ui">
      <thead>
        <tr className="border-b border-border text-left">
          {block.head.map((cell, index) => (
            <th key={index} className="py-1.5 pr-4 text-label text-muted-foreground">
              {inlines(cell)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {block.rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, column) => (
              <td key={column} className="py-1.5 pr-4">
                {inlines(cell)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function inlines(list: Inline[]): ReactNode {
  return list.map((item, index) => {
    if (item.kind === "code")
      return (
        <code key={index} className="bg-muted px-1 py-px font-mono text-[0.84em]">
          {item.value}
        </code>
      );
    if (item.kind === "strong") return <strong key={index}>{item.value}</strong>;
    if (item.kind === "em") return <em key={index}>{item.value}</em>;
    return <span key={index}>{item.value}</span>;
  });
}
