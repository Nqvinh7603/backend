"use client";

import { Clock, RotateCcw, StepForward } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isFinished, isLockedExercise, type CodeExercise, type GradedRun, type GradedTest, type Run, type RunMode, type TestNotes } from "@/features/coderun/api";
import { CodeTrialNote, Hints, LoadError, SolutionPanel, SolvedMark, useExercise, useWorkbench, type Bench } from "@/features/coderun/code-exercise";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { codeStrings, verdictLabel } from "@/features/coderun/strings";
import { CaseChips, MonoBlock, RunButtons, RunHistory, VerdictLine, WhyWrong } from "@/features/coderun/workspace/parts";
import { diffLines } from "@/features/coderun/workspace/result-diff";
import { workspaceStrings } from "@/features/coderun/workspace/strings";
import { useRunHistory } from "@/features/coderun/workspace/use-run-history";
import { ExerciseWorkspace, type ConsoleTab, type PaneTab, type WorkspaceNav } from "@/features/coderun/workspace/workspace";
import type { RunRecord } from "@/features/coderun/workspace/workspace-state";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { handOff } from "@/features/trace/api";
import { traceStrings } from "@/features/trace/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import "@/features/coderun/coderun.css";

const JavaEditor = dynamic(() => import("@/features/coderun/java-editor").then((module) => module.JavaEditor), {
  ssr: false,
  loading: () => <div className="h-full bg-card" aria-hidden="true" />,
});

type Props = {
  locale: Locale;
  slug: string;
  nav: WorkspaceNav;
  statement: ReactNode;
  limits: ReactNode;
  lab: string | null;
};

// Màn làm một bài Java (/practice/<slug>/). Đề dựng sẵn trên server (statement, limits); ví dụ, code mẫu, gợi ý, lời giải
// và tiến độ đến từ API theo phiên thành viên. Chạy / nộp đi qua API như cũ (useWorkbench), giao diện chỉ đổi cách bày.
export function PracticeWorkspace(props: Props) {
  const text = codeStrings(props.locale);
  const { exercise, retry } = useExercise(props.slug, props.locale);
  // Giữ ở đây: khung lúc chờ API và khung lúc có dữ liệu là hai cây khác nhau, state trong khung sẽ mất khi dữ liệu về.
  const [paneTab, setPaneTab] = useState<PaneTab>("statement");
  if (exercise && typeof exercise === "object" && isLockedExercise(exercise)) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-8">
        <ProLockPanel locale={props.locale} variant="runner" proOnly />
      </div>
    );
  }
  if (exercise && typeof exercise === "object") return <LoadedWorkspace {...props} exercise={exercise} paneTab={paneTab} onPaneTab={setPaneTab} />;
  const placeholder = exercise === null ? <Skeleton className="h-24 w-full" /> : <LoadError text={text.unavailable} retry={text.retry} onRetry={retry} />;
  return (
    <ExerciseWorkspace
      locale={props.locale}
      nav={props.nav}
      paneTab={paneTab}
      onPaneTab={setPaneTab}
      panes={{
        statement: props.statement,
        help: placeholder,
        submissions: placeholder,
      }}
      editorBar={<span className="font-mono text-meta text-muted-foreground">Main.java</span>}
      editor={<div className="h-full bg-card" aria-busy="true" />}
      consoleTab="tests"
      onConsoleTab={() => undefined}
      tests={<div className="p-4">{placeholder}</div>}
      result={null}
      actions={<RunButtons locale={props.locale} busy={null} disabled onRun={() => undefined} onSubmit={() => undefined} />}
      onRun={() => undefined}
      onSubmit={() => undefined}
      resultVersion={0}
    />
  );
}

function record(mode: RunMode, run: Run | null, error: string | null, locale: Locale): Omit<RunRecord, "at"> {
  const kind = mode === "SUBMIT" ? "submit" : "run";
  const result = run?.result;
  if (!result) return { mode: kind, status: "error", note: error ?? undefined };
  if (!result.compiled)
    return {
      mode: kind,
      status: "error",
      note: codeStrings(locale).compileError,
    };
  const ms = result.tests.reduce((sum, test) => sum + test.timeMs, 0);
  const status = result.passed === result.total ? (mode === "SUBMIT" ? "accepted" : "passed") : "failed";
  return { mode: kind, status, passed: result.passed, total: result.total, ms };
}

function LoadedWorkspace({ locale, slug, nav, statement, limits, lab, exercise, paneTab, onPaneTab }: Props & { exercise: CodeExercise; paneTab: PaneTab; onPaneTab: (tab: PaneTab) => void }) {
  const text = codeStrings(locale);
  const ws = workspaceStrings(locale);
  const editor = useRef<JavaEditorHandle>(null);
  const history = useRunHistory(`java:${slug}`);
  const bench = useWorkbench(locale, exercise, editor, ({ mode, run, error }) => history.add(record(mode, run, error, locale)));
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("tests");
  const [testCase, setTestCase] = useState(0);
  const [version, setVersion] = useState(0);
  const ready = bench.canRun && bench.busy === null && bench.source !== null;

  const go = (mode: RunMode) => {
    if (!ready) return;
    setConsoleTab("result");
    setVersion((value) => value + 1);
    void bench.execute(mode);
  };

  const result = bench.run?.result;
  const mark = result ? (result.compiled && result.passed === result.total ? "pass" : "fail") : null;

  const statementPane = (
    <>
      {statement}
      <section className="mt-6" aria-label={text.examplesTitle}>
        {exercise.examples.map((example, index) => (
          <div key={index} className="mt-4 first:mt-0">
            <p className="text-ui font-semibold text-foreground">{text.example(index + 1)}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <MonoBlock label={text.input} value={example.input} empty={text.empty} />
              <MonoBlock label={text.expected} value={example.output} empty={text.empty} />
            </div>
          </div>
        ))}
      </section>
      <div className="mt-6">{limits}</div>
      <p className="mt-3 text-desc text-muted-foreground">
        {text.limits(exercise.timeLimitMs, exercise.memoryMb)}. {text.lead(exercise.examples.length, exercise.hiddenTests)}
      </p>
    </>
  );

  const helpPane = (
    <>
      <Hints locale={locale} slug={exercise.slug} hints={exercise.hints} />
      <SolutionPanel locale={locale} slug={exercise.slug} progress={bench.progress} className="mt-8" />
      {lab && (
        <Link href={localePath(locale, `/project/${lab}/`)} className="mt-8 inline-flex h-9 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          {locale === "vi" ? "Mở bài trong dự án MiniWallet" : "Open it in the MiniWallet project"}
        </Link>
      )}
    </>
  );

  const progress = bench.progress;
  const summary = (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
      {bench.solved && <SolvedMark label={text.solved} />}
      <p className="text-desc text-muted-foreground tabular-nums">
        {locale === "vi"
          ? `Tài khoản của bạn: ${progress.runs} lần chạy, ${progress.submits} lần nộp, ${progress.failedSubmits} lần nộp chưa đạt.`
          : `Your account: ${progress.runs} runs, ${progress.submits} submissions, ${progress.failedSubmits} failed.`}
      </p>
    </div>
  );

  const pending = bench.run && !isFinished(bench.run) ? bench.run : null;

  return (
    <ExerciseWorkspace
      locale={locale}
      nav={nav}
      paneTab={paneTab}
      onPaneTab={onPaneTab}
      panes={{
        statement: statementPane,
        help: helpPane,
        submissions: <RunHistory locale={locale} runs={history.runs} summary={summary} />,
      }}
      submissionsCount={history.runs.length}
      editorBar={
        <>
          <span className="font-mono text-meta text-muted-foreground">Main.java</span>
          {bench.solved && <SolvedMark label={text.solved} />}
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={bench.reset} disabled={bench.busy !== null || bench.source === null}>
            <RotateCcw />
            {text.reset}
          </Button>
        </>
      }
      editor={
        bench.source === null ? (
          <div className="h-full bg-card" aria-hidden="true" />
        ) : (
          <JavaEditor ref={editor} fill initialValue={bench.source} onChange={bench.setSource} onRun={() => go("RUN")} diagnostics={bench.diagnostics} label={`${exercise.title}: Main.java`} />
        )
      }
      consoleTab={consoleTab}
      onConsoleTab={setConsoleTab}
      resultMark={mark}
      tests={
        <div className="space-y-4 p-4">
          {!bench.canRun && <ProLockPanel locale={locale} variant="runner" proOnly={exercise.access === "pro_only"} />}
          {bench.canRun && bench.trial && <CodeTrialNote locale={locale} trial={bench.trial} />}
          <CaseChips count={exercise.examples.length} active={testCase} onSelect={setTestCase} label={(index) => ws.caseChip(index + 1)} />
          {exercise.examples[testCase] && (
            <div className="grid gap-3 xl:grid-cols-2">
              <MonoBlock label={text.input} value={exercise.examples[testCase].input} empty={text.empty} />
              <MonoBlock label={text.expected} value={exercise.examples[testCase].output} empty={text.empty} />
            </div>
          )}
          <p className="text-meta text-muted-foreground">
            {locale === "vi"
              ? `Chạy dùng ${exercise.examples.length} ví dụ trên. Nộp bài chạy thêm ${exercise.hiddenTests} test ẩn.`
              : `Run uses the ${exercise.examples.length} examples above. Submit also runs ${exercise.hiddenTests} hidden tests.`}
          </p>
        </div>
      }
      result={<ResultPane locale={locale} bench={bench} pending={pending} proOnly={exercise.access === "pro_only"} onLine={(line) => editor.current?.focusLine(line)} />}
      footerStatus={
        pending ? (
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            {pending.status === "QUEUED" ? text.queued(pending.queuePosition) : text.running}
          </span>
        ) : undefined
      }
      actions={<RunButtons locale={locale} busy={bench.busy} disabled={!ready} onRun={() => go("RUN")} onSubmit={() => go("SUBMIT")} />}
      onRun={() => go("RUN")}
      onSubmit={() => go("SUBMIT")}
      resultVersion={version}
    />
  );
}

function ResultPane({ locale, bench, pending, proOnly, onLine }: { locale: Locale; bench: Bench; pending: Run | null; proOnly: boolean; onLine: (line: number) => void }) {
  const text = codeStrings(locale);
  const ws = workspaceStrings(locale);
  const result = bench.run?.result;
  return (
    <div className="space-y-4 p-4">
      {!bench.canRun && <ProLockPanel locale={locale} variant="runner" proOnly={proOnly} />}
      {pending && (
        <div>
          <div className="coderun-progress h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span />
          </div>
          <p className="mt-2 flex items-center gap-2 text-ui text-muted-foreground">
            <Clock className="size-4" aria-hidden="true" />
            {pending.status === "QUEUED" ? text.queued(pending.queuePosition) : text.running}
          </p>
        </div>
      )}
      {bench.notice && (
        <p role={bench.notice.tone === "error" ? "alert" : "status"} className={cn("px-3 py-2.5 text-ui", bench.notice.tone === "error" ? "bg-destructive/5 text-destructive" : "bg-warning-bg text-warning")}>
          {bench.notice.text}
        </p>
      )}
      {!pending && !result && !bench.notice && <p className="text-ui text-muted-foreground">{ws.noRunYet}</p>}
      {!pending && result && bench.run && <GradedResult key={bench.run.id} locale={locale} result={result} notes={bench.run.notes} mode={bench.run.mode} onLine={onLine} source={bench.source ?? ""} />}
    </div>
  );
}

function GradedResult({ locale, result, notes, mode, onLine, source }: { locale: Locale; result: GradedRun; notes?: TestNotes | null; mode: RunMode; onLine: (line: number) => void; source: string }) {
  const text = codeStrings(locale);
  const firstFailing = Math.max(
    0,
    result.tests.findIndex((test) => test.verdict !== "PASSED"),
  );
  const [active, setActive] = useState(firstFailing);
  if (!result.compiled)
    return (
      <div>
        <VerdictLine tone="fail" title={text.compileError} />
        {result.diagnostics.length > 0 && (
          <ul className="mt-3 divide-y divide-border border-y border-border">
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
    );
  const ms = result.tests.reduce((sum, test) => sum + test.timeMs, 0);
  const all = result.passed === result.total;
  let examples = 0;
  let hidden = 0;
  const names = result.tests.map((test) => (test.hidden ? text.hidden(++hidden) : `Case ${++examples}`));
  const test = result.tests[active];
  return (
    <div>
      <VerdictLine
        tone={all ? "pass" : "fail"}
        title={all && mode === "SUBMIT" ? text.accepted : all ? text.passed(result.passed, result.total) : verdictLabel(locale, result.tests[firstFailing].verdict)}
        detail={all ? `${ms} ms` : `${text.passed(result.passed, result.total)}, ${ms} ms`}
      />
      <div className="mt-3 flex flex-wrap gap-1.5">
        {result.tests.map((item, index) => (
          <button
            key={item.index}
            type="button"
            aria-pressed={active === index}
            onClick={() => setActive(index)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-ui transition-colors",
              active === index ? "border-primary bg-primary-light font-semibold text-primary" : "border-border text-muted-foreground hover:bg-item-hover hover:text-foreground",
            )}
          >
            <span className={cn("size-1.5 rounded-full", item.verdict === "PASSED" ? "bg-success" : item.verdict === "NOT_RUN" ? "bg-border-strong" : "bg-destructive")} aria-hidden="true" />
            {names[index]}
            <span className="sr-only">: {verdictLabel(locale, item.verdict)}</span>
          </button>
        ))}
      </div>
      {test && <TestDetail locale={locale} test={test} note={notes?.[test.index]?.[locale]} source={source} />}
    </div>
  );
}

// source: code vừa chạy. Ví dụ sai (không phải test ẩn) có lối sang "Chạy từng dòng" với đúng code và đầu vào đó, để xem sai từ dòng nào.
function TestDetail({ locale, test, note, source }: { locale: Locale; test: GradedTest; note?: string; source: string }) {
  const text = codeStrings(locale);
  const passed = test.verdict === "PASSED";
  return (
    <div className="mt-4 space-y-3">
      <p className="flex flex-wrap gap-x-4 text-ui">
        <span className={cn("font-semibold", passed ? "text-success" : test.verdict === "NOT_RUN" ? "text-muted-foreground" : "text-destructive")}>{verdictLabel(locale, test.verdict)}</span>
        {test.verdict !== "NOT_RUN" && (
          <span className="text-muted-foreground tabular-nums">
            {test.timeMs} ms
            {test.memoryKb > 0 && ` · ${Math.max(1, Math.round(test.memoryKb / 1024))} MB`}
          </span>
        )}
      </p>
      {test.hidden ? (
        <>
          {note && <WhyWrong title={text.hiddenNote} why={note} />}
          <p className="text-desc text-muted-foreground">{text.hiddenOnly}</p>
        </>
      ) : (
        <>
          <MonoBlock label={text.input} value={test.input} empty={text.empty} />
          {passed ? <MonoBlock label={text.actual} value={test.stdout} empty={text.empty} /> : <OutputDiff locale={locale} expected={test.expected} actual={test.stdout} />}
        </>
      )}
      {test.stderr && <MonoBlock label={text.stderr} value={test.stderr} empty={text.empty} tone="error" />}
      {!test.hidden && !passed && test.verdict !== "NOT_RUN" && source && (
        <Button asChild variant="outline" size="sm">
          <Link href={localePath(locale, "/practice/trace/")} onClick={() => handOff(source, test.input ?? "")}>
            <StepForward />
            {traceStrings(locale).fromExercise}
          </Link>
        </Button>
      )}
    </div>
  );
}

// Kết quả đúng và bạn in ra, từng dòng cạnh nhau; dòng lệch tô đỏ (luật so như máy chấm: bỏ khoảng trắng cuối dòng).
function OutputDiff({ locale, expected, actual }: { locale: Locale; expected: string | null; actual: string | null }) {
  const text = codeStrings(locale);
  const diff = diffLines(expected, actual);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-label text-muted-foreground">{`${text.expected} / ${text.actual}`}</p>
        {diff.firstMismatch !== null && <p className="text-meta text-destructive">{locale === "vi" ? `Lệch từ dòng ${diff.firstMismatch}` : `Differs from line ${diff.firstMismatch}`}</p>}
      </div>
      <div className="mt-1 max-h-72 overflow-auto rounded-xl border border-border">
        <table className="w-full border-collapse font-mono text-desc">
          <thead className="sticky top-0 bg-muted-solid">
            <tr>
              <th scope="col" className="w-10 border-b border-border px-2 py-1 text-right text-meta font-normal text-muted-foreground">
                #
              </th>
              <th scope="col" className="border-b border-border px-3 py-1 text-left font-sans text-label text-muted-foreground">
                {text.expected}
              </th>
              <th scope="col" className="border-b border-l border-border px-3 py-1 text-left font-sans text-label text-muted-foreground">
                {text.actual}
              </th>
            </tr>
          </thead>
          <tbody>
            {diff.rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-2 text-muted-foreground">
                  {text.empty}
                </td>
              </tr>
            )}
            {diff.rows.map((row) => (
              <tr key={row.line} className={cn(!row.same && "bg-destructive/8")}>
                <td className="px-2 py-0.5 text-right align-top text-meta text-muted-foreground tabular-nums">{row.line}</td>
                <td className="px-3 py-0.5 align-top whitespace-pre text-foreground">{row.expected ?? <span className="text-muted-foreground italic">—</span>}</td>
                <td className={cn("border-l border-border px-3 py-0.5 align-top whitespace-pre", row.same ? "text-foreground" : "text-destructive")}>
                  {row.actual ?? <span className="text-muted-foreground italic">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
