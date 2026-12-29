"use client";

import { ArrowLeft, Check, ChevronDown, Circle, CircleAlert, LoaderCircle, Lock, Play, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useReducer, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/features/api/client";
import { JavaEditor, type JavaEditorHandle } from "@/features/coderun/java-editor";
import { InlineText, StatementView } from "@/features/coderun/statement-view";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fetchAwsLab, fetchAwsRun, fetchAwsSolution, startAwsRun } from "./api";
import { awsLabsListHref } from "./gate";
import { IDLE, awsPollDelay, errorFrom, isBusy, reduceRun, runProgress, runSteps, type RunError, type RunState, type StepStatus } from "./run-model";
import { awsStrings, pick, type AwsStrings } from "./strings";
import type { AwsLabDetail, AwsResult } from "./types";
import "@/features/coderun/coderun.css";

type Load = { status: "loading" } | { status: "error" } | { status: "missing" } | { status: "ready"; lab: AwsLabDetail };

// Một AWS lab: đề, gợi ý, điểm chấm (cột trái) | editor, Chạy, tiến độ, kết quả từng điểm chấm, output (cột phải từ
// 72rem; hẹp hơn thì xếp chồng). Chạy = một lượt bất đồng bộ ở máy chấm: chờ máy → khởi động AWS giả lập → chạy → chấm.
export function AwsLabScreen({ slug, locale }: { slug: string; locale: Locale }) {
  const t = awsStrings(locale);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    fetchAwsLab(slug)
      .then((lab) => isCurrent && setLoad({ status: "ready", lab }))
      .catch((error) => isCurrent && setLoad({ status: error instanceof ApiError && error.status === 404 ? "missing" : "error" }));
    return () => {
      isCurrent = false;
    };
  }, [slug, reload]);

  if (load.status !== "ready")
    return (
      <Frame t={t} locale={locale}>
        {load.status === "loading" && (
          <div className="mt-6 space-y-3" aria-busy="true">
            <p className="sr-only" role="status">
              {t.loading}
            </p>
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-6 h-72 w-full" />
          </div>
        )}
        {load.status === "missing" && <p className="mt-6 text-lead text-foreground">{t.notFound}</p>}
        {load.status === "error" && (
          <div className="mt-6">
            <p className="text-lead text-foreground">{t.loadError}</p>
            <Button variant="outline" className="mt-4" onClick={() => (setLoad({ status: "loading" }), setReload((n) => n + 1))}>
              {t.retry}
            </Button>
          </div>
        )}
      </Frame>
    );
  return <LabView key={load.lab.slug} lab={load.lab} t={t} locale={locale} onPassed={() => setReload((n) => n + 1)} />;
}

function Frame({ t, locale, children }: { t: AwsStrings; locale: Locale; children: React.ReactNode }) {
  return (
    <div className="mx-0 w-full max-w-[104rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <Link href={awsLabsListHref(locale)} className="inline-flex min-h-6 items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t.backToList}
      </Link>
      {children}
    </div>
  );
}

function LabView({ lab, t, locale, onPassed }: { lab: AwsLabDetail; t: AwsStrings; locale: Locale; onPassed: () => void }) {
  const editor = useRef<JavaEditorHandle>(null);
  const script = useRef(lab.lastScript ?? lab.starter);
  const alive = useRef(true);
  const [state, dispatch] = useReducer(reduceRun, lab.lastRun ? ({ status: "done", run: lab.lastRun } as RunState) : IDLE);
  const [now, setNow] = useState(0);
  const [hints, setHints] = useState(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Đồng hồ cho bước "khởi động" → "chạy": chỉ chạy khi có lượt đang chạy.
  useEffect(() => {
    if (state.status !== "running") return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [state.status]);

  async function run() {
    if (isBusy(state) || lab.locked) return;
    dispatch({ type: "start" });
    try {
      let current = await startAwsRun(lab.slug, script.current);
      if (!alive.current) return;
      dispatch({ type: "received", run: current, now: Date.now() });
      for (let i = 0; (current.phase === "QUEUED" || current.phase === "RUNNING") && alive.current; i++) {
        await new Promise((resolve) => window.setTimeout(resolve, awsPollDelay(i)));
        current = await fetchAwsRun(current.id);
        if (alive.current) dispatch({ type: "received", run: current, now: Date.now() });
      }
      // Lần đầu đạt hết: tải lại bài để có "ý cần nhớ" và lời giải mẫu.
      if (alive.current && current.result?.passed && !lab.passed) onPassed();
    } catch (error) {
      if (!alive.current) return;
      dispatch({ type: "error", error: error instanceof ApiError ? errorFrom(error.status, error.code, error.retryAfter, error.message) : { kind: "error" } });
    }
  }

  function resetStarter() {
    script.current = lab.starter;
    editor.current?.setValue(lab.starter);
  }

  const busy = isBusy(state);
  return (
    <Frame t={t} locale={locale}>
      <header className="mt-4 max-w-[60rem]">
        <h1 className="text-title-sm text-balance text-foreground wrap-anywhere sm:text-title">{pick(lab.title, locale)}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          <span className="tabular-nums">AWS lab {lab.order}</span>
          <LevelMeter level={lab.level} label={t.level[lab.level]} />
          <span>{t.minutes(lab.minutes)}</span>
          <span className="font-mono">{t.mode[lab.mode]}</span>
          <span>{lab.access === "FREE" ? t.free : t.pro}</span>
          {lab.passed && (
            <span className="inline-flex items-center gap-1 font-medium text-success">
              <Check className="size-3.5" aria-hidden="true" />
              {t.passed}
            </span>
          )}
        </p>
        <p className="mt-2 max-w-prose text-lead text-muted-foreground">{pick(lab.summary, locale)}</p>
        {!lab.locked && <p className="mt-2 max-w-prose text-lead text-foreground/85">{t.howTo(lab.mode)}</p>}
      </header>

      {lab.locked ? (
        // Bài khoá: API chỉ trả tên, tóm tắt và số phút (không đề, gợi ý, điểm chấm).
        <div className="mt-8 max-w-[34rem]">
          <ProCard t={t} locale={locale} />
        </div>
      ) : (
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 @container xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] xl:gap-10 2xl:grid-cols-[minmax(0,38rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="task-title">
            <h2 id="task-title" className="text-subhead text-foreground">
              {t.task}
            </h2>
            {lab.task && <StatementView markdown={pick(lab.task, locale)} className="mt-3" />}
          </section>
          <section aria-labelledby="checks-title">
            <h2 id="checks-title" className="text-subhead text-foreground">
              {t.checks}
            </h2>
            <p className="mt-1 text-desc text-muted-foreground">{t.checksLead}</p>
            <ol className="mt-3 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card">
              {lab.checks.map((check) => (
                <li key={check.id} className="px-4 py-2.5 text-desc text-foreground">
                  <InlineText text={pick(check.title, locale)} />
                </li>
              ))}
            </ol>
          </section>
          {lab.hints.length > 0 && (
            <section aria-labelledby="hints-title">
              <h2 id="hints-title" className="text-subhead text-foreground">
                {t.hints}
              </h2>
              {hints > 0 && (
                <ol className="mt-3 list-decimal space-y-3 pl-6 marker:text-muted-foreground">
                  {lab.hints.slice(0, hints).map((hint, index) => (
                    <li key={index} className="text-desc text-foreground wrap-anywhere">
                      <InlineText text={pick(hint, locale)} />
                    </li>
                  ))}
                </ol>
              )}
              {hints < lab.hints.length && (
                <Button variant="outline" size="sm" className="mt-3" onClick={() => setHints((n) => n + 1)}>
                  {t.showHint(hints + 1)}
                </Button>
              )}
            </section>
          )}
          {lab.takeaway && (
            <section aria-labelledby="takeaway-title" className="rounded-2xl border border-border bg-card p-4">
              <h2 id="takeaway-title" className="text-ui font-semibold text-foreground">
                {t.takeaway}
              </h2>
              <p className="mt-2 text-desc text-foreground">
                <InlineText text={pick(lab.takeaway, locale)} />
              </p>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-6">
            <>
              <section aria-label={t.editorLabel(lab.mode)} className="overflow-clip rounded-2xl border border-border bg-card">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5">
                  <span className="font-mono text-meta text-muted-foreground">{lab.mode === "CLI" ? "main.sh" : "main.tf"}</span>
                  <Button variant="ghost" size="sm" onClick={resetStarter} disabled={busy}>
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    {t.resetStarter}
                  </Button>
                </div>
                <JavaEditor ref={editor} initialValue={lab.lastScript ?? lab.starter} onChange={(value) => (script.current = value)} onRun={() => void run()} diagnostics={[]} label={t.editorLabel(lab.mode)} language={[]} indent={2} placeholderText={lab.mode === "CLI" ? "aws s3api …" : 'resource "aws_…" "…" { }'} />
              </section>
              <div className="flex flex-wrap items-center gap-3">
                <Button onClick={() => void run()} disabled={busy}>
                  {busy ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                  {busy ? t.running : t.run}
                </Button>
                <ProgressLine state={state} now={now} t={t} mode={lab.mode} />
              </div>
              <ResultPanel lab={lab} state={state} now={now} t={t} locale={locale} />
              {(lab.passed || (state.status === "done" && state.run.solutionUnlocked)) && <Solution slug={lab.slug} t={t} />}
            </>
        </div>
      </div>
      )}
    </Frame>
  );
}

function ProgressLine({ state, now, t, mode }: { state: RunState; now: number; t: AwsStrings; mode: AwsLabDetail["mode"] }) {
  const progress = runProgress(state, now);
  const text = !progress ? null : progress.kind === "sending" ? t.sending : progress.kind === "queued" ? t.queued(progress.position, progress.etaSeconds) : progress.kind === "boot" ? t.boot : t.runningScript(mode);
  return (
    <p className="min-h-6 text-desc text-muted-foreground" role="status" aria-live="polite">
      {text}
    </p>
  );
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === "done") return <Check className="size-4 text-primary" aria-hidden="true" />;
  if (status === "failed") return <X className="size-4 text-destructive" aria-hidden="true" />;
  if (status === "active") return <LoaderCircle className="size-4 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />;
  return <Circle className="size-4 text-border-strong" aria-hidden="true" />;
}

function errorText(error: RunError, t: AwsStrings) {
  if (error.kind === "rate") return t.rateLimited(error.seconds);
  if (error.kind === "offline") return t.offline;
  if (error.kind === "pro") return t.proBody;
  if (error.kind === "run") return error.detail ? `${t.runFailed} (${error.detail})` : t.runFailed;
  return error.detail || t.actionError;
}

function ResultPanel({ lab, state, now, t, locale }: { lab: AwsLabDetail; state: RunState; now: number; t: AwsStrings; locale: Locale }) {
  const steps = runSteps(state, now);
  const result: AwsResult | null = state.status === "done" ? (state.run.result ?? null) : null;
  return (
    <section aria-labelledby="result-title" className="overflow-clip rounded-2xl border border-border bg-card">
      <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-2">
        <h2 id="result-title" className="text-ui font-semibold text-foreground">
          {t.resultTitle}
        </h2>
        <ol className="flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
          {steps.map((step) => (
            <li key={step.key} className="inline-flex items-center gap-1.5">
              <StepIcon status={step.status} />
              <span>{t.steps[step.key]}</span>
              <span className="sr-only">: {t.stepStatus[step.status]}</span>
            </li>
          ))}
        </ol>
      </header>
      <div className="px-4 py-4" aria-live="polite">
        {state.status === "failed" && (
          <p role="alert" className={cn("flex items-start gap-2 text-desc", state.error.kind === "rate" ? "text-foreground" : "text-destructive")}>
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {errorText(state.error, t)}
          </p>
        )}
        {state.status === "idle" && <p className="text-desc text-muted-foreground">{t.resultEmpty}</p>}
        {isBusy(state) && (
          <div className="coderun-progress h-0.5 w-full overflow-hidden rounded-full bg-border" aria-hidden="true">
            <span />
          </div>
        )}
        {result && <Graded lab={lab} result={result} t={t} locale={locale} />}
      </div>
    </section>
  );
}

function Graded({ lab, result, t, locale }: { lab: AwsLabDetail; result: AwsResult; t: AwsStrings; locale: Locale }) {
  const ok = result.checks.filter((c) => c.passed).length;
  const outcome = new Map(result.checks.map((c) => [c.id, c]));
  return (
    <>
      <p className={cn("flex items-center gap-2 text-ui font-semibold", result.passed ? "text-primary" : "text-foreground")}>
        {result.passed ? <Check className="size-4" aria-hidden="true" /> : <X className="size-4 text-destructive" aria-hidden="true" />}
        {result.passed ? t.allPassed : t.somePassed(ok, result.checks.length)}
      </p>
      <ul className="mt-3 divide-y divide-border border-t border-border">
        {lab.checks.map((check) => {
          const got = outcome.get(check.id);
          const passed = got?.passed === true;
          return (
            <li key={check.id} className="flex items-start gap-2.5 py-2.5">
              {passed ? <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-label="✓" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="✗" />}
              <div className="min-w-0 text-desc">
                <p className="text-foreground">
                  <InlineText text={pick(check.title, locale)} />
                </p>
                {!passed && (
                  <p className="mt-0.5 text-muted-foreground wrap-anywhere">
                    <InlineText text={pick(check.explain, locale)} />
                    {got?.found && (
                      <span className="mt-0.5 block font-mono text-meta">
                        {t.found}: {got.found}
                      </span>
                    )}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {result.timedOut && <p className="mt-3 text-desc text-destructive">{t.timedOut}</p>}
      <details className="group mt-4">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-ui font-medium text-foreground">
          <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          {t.output} <span className="ml-1.5 font-normal text-muted-foreground">{t.exit(result.scriptExit)}</span>
        </summary>
        <pre className="mt-2 max-h-96 overflow-auto border border-border bg-background p-3 font-mono text-meta whitespace-pre-wrap text-foreground wrap-anywhere">{result.output || t.outputEmpty}</pre>
        {result.outputExceeded && <p className="mt-1 text-meta text-muted-foreground">{t.outputCut}</p>}
        <p className="mt-1 text-meta text-muted-foreground tabular-nums">{t.timing(result.bootMs, result.scriptMs)}</p>
      </details>
    </>
  );
}

function Solution({ slug, t }: { slug: string; t: AwsStrings }) {
  const [solution, setSolution] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  async function show() {
    try {
      setSolution((await fetchAwsSolution(slug)).solution);
    } catch {
      setFailed(true);
    }
  }
  return (
    <section aria-labelledby="solution-title" className="rounded-2xl border border-border bg-card px-4 py-3">
      <h2 id="solution-title" className="text-ui font-semibold text-foreground">
        {t.solution}
      </h2>
      {solution === null ? (
        <>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void show()}>
            {t.showSolution}
          </Button>
          {failed && <p className="mt-2 text-desc text-destructive">{t.actionError}</p>}
        </>
      ) : (
        <pre className="mt-2 max-h-[32rem] overflow-auto border border-border bg-background p-3 font-mono text-meta whitespace-pre-wrap text-foreground wrap-anywhere">{solution}</pre>
      )}
    </section>
  );
}

function ProCard({ t, locale }: { t: AwsStrings; locale: Locale }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <p className="flex items-center gap-2 text-ui font-semibold text-foreground">
        <Lock className="size-4" aria-hidden="true" />
        {t.proTitle}
      </p>
      <p className="mt-2 text-desc text-muted-foreground">{t.proBody}</p>
      <Button asChild className="mt-4">
        <Link href={`${localePath(locale, "/pro/")}?ref=aws-lab`}>{t.proCta}</Link>
      </Button>
    </section>
  );
}
