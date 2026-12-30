"use client";

import { ChevronLeft, ChevronRight, Clock, LoaderCircle, Pause, Play, RotateCcw, StepForward } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { withNextHref } from "@/features/auth/post-auth";
import type { Diagnostic } from "@/features/coderun/api";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { pollDelay } from "@/features/coderun/poll";
import { localePath, type Locale } from "@/lib/i18n";
import { DRAFT, fetchQuota, fetchTrace, isSettled, startTrace, takeHandoff, type TraceQuota, type TraceRun } from "./api";
import { Memory } from "./memory";
import { changedKeys, changes, parseTrace, replay } from "./replay";
import { samplesFor } from "./samples";
import { sentence } from "./sentence";
import { traceStrings } from "./strings";
import type { WireTrace } from "./types";
import "@/features/coderun/coderun.css";
import "./trace.css";

const JavaEditor = dynamic(() => import("@/features/coderun/java-editor").then((module) => module.JavaEditor), { ssr: false, loading: () => <div className="h-full bg-card" aria-hidden="true" /> });

const MAX_SOURCE_BYTES = 20_000;
const PLAY_MS = 900;
const STARTER = { vi: 'void main() {\n  int tong = 0;\n  for (int i = 1; i <= 3; i++) {\n    tong += i;\n  }\n  IO.println(tong);\n}\n', en: 'void main() {\n  int sum = 0;\n  for (int i = 1; i <= 3; i++) {\n    sum += i;\n  }\n  IO.println(sum);\n}\n' };

type Shown = { trace: WireTrace; code: string };
type Block = "guest" | "quota" | null;

// Trang /practice/trace/. Mở ra với một ví dụ đã ghi sẵn, nên có thứ để bấm ngay (khách cũng vậy). Chạy code tự viết đi qua
// /api/trace: cần đăng nhập, tài khoản miễn phí có số lượt theo ngày. Dấu vết luôn thuộc về đúng đoạn code đã chạy: sửa code
// thì bảng bước tắt cho tới khi chạy lại.
export function TraceStudio({ locale }: { locale: Locale }) {
  const text = traceStrings(locale);
  const samples = useMemo(() => samplesFor(locale), [locale]);
  const { user, isLoading } = useCurrentUser();
  const pathname = usePathname();
  const editor = useRef<JavaEditorHandle>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [ready, setReady] = useState(0);
  const [code, setCode] = useState(samples[0].code);
  const [stdin, setStdin] = useState(samples[0].stdin);
  const [shown, setShown] = useState<Shown | null>({ trace: samples[0].trace, code: samples[0].code });
  const [index, setIndex] = useState(0);
  const [isPlaying, setPlaying] = useState(false);
  const [busy, setBusy] = useState<TraceRun | "starting" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [block, setBlock] = useState<Block>(null);
  const [quota, setQuota] = useState<TraceQuota | null>(null);
  const alive = useRef(true);

  const load = (nextCode: string, nextStdin: string, trace: WireTrace | null) => {
    setCode(nextCode);
    setStdin(nextStdin);
    setShown(trace ? { trace, code: nextCode } : null);
    setIndex(0);
    setPlaying(false);
    setNotice(null);
    setBlock(null);
    setEditorKey((key) => key + 1);
  };

  useEffect(() => {
    alive.current = true;
    // Code gửi từ trang khác (bài tập, bài học) thay ví dụ mặc định, ngay sau khi trang dựng xong.
    const timer = window.setTimeout(() => {
      const handoff = takeHandoff();
      if (!handoff) return;
      setCode(handoff.code);
      setStdin(handoff.stdin);
      setShown(null);
      setEditorKey((key) => key + 1);
    }, 0);
    return () => {
      alive.current = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let on = true;
    fetchQuota().then((value) => on && setQuota(value)).catch(() => undefined);
    return () => {
      on = false;
    };
  }, [user]);

  const sample = samples.find((item) => item.code === code);
  const isStale = shown !== null && shown.code !== code;
  const active = shown && !isStale ? shown.trace : null;
  const steps = useMemo(() => (active && active.status !== "compile" ? replay(active) : []), [active]);
  const step = steps[Math.min(index, steps.length - 1)];
  const before = steps[Math.min(index, steps.length - 1) - 1];
  const isLast = index >= steps.length - 1;
  const changed = useMemo(() => (step ? changedKeys(changes(before, step)) : new Set<string>()), [before, step]);
  const diagnostics = useMemo<Diagnostic[]>(() => (active?.status === "compile" ? (active.errors ?? []).filter((item) => item.line > 0).map((item) => ({ line: item.line, severity: "error", message: item.message })) : []), [active]);

  // Bản nháp của code tự viết (không lưu ví dụ có sẵn).
  useEffect(() => {
    if (sample) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT, JSON.stringify({ code, stdin }));
      } catch {
        // Trình duyệt chặn localStorage: không nhớ bản nháp.
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [code, stdin, sample]);

  useEffect(() => {
    editor.current?.markLines(step && step.line > 0 ? step.line : null, before && before.line > 0 && before.kind !== "return" ? before.line : null);
  }, [step, before, ready]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setIndex((value) => {
        if (value >= steps.length - 2) setPlaying(false);
        return Math.min(steps.length - 1, value + 1);
      });
    }, PLAY_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, steps.length]);

  const go = (to: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(steps.length - 1, to)));
  };

  const openMine = () => {
    let draft = { code: STARTER[locale], stdin: "" };
    try {
      const saved = JSON.parse(window.localStorage.getItem(DRAFT) ?? "null") as { code?: unknown; stdin?: unknown } | null;
      if (saved && typeof saved.code === "string" && saved.code.trim()) draft = { code: saved.code, stdin: typeof saved.stdin === "string" ? saved.stdin : "" };
    } catch {
      // như trên
    }
    load(draft.code, draft.stdin, null);
  };

  const run = async () => {
    if (busy || isLoading || !code.trim()) return;
    setPlaying(false);
    setNotice(null);
    if (!user) return setBlock("guest");
    if (new TextEncoder().encode(code).length > MAX_SOURCE_BYTES) return setNotice(text.tooLong);
    setBlock(null);
    setBusy("starting");
    const ran = code;
    try {
      let current = await startTrace(ran, stdin);
      for (let attempt = 0; !isSettled(current) && alive.current; attempt++) {
        setBusy(current);
        await new Promise((resolve) => window.setTimeout(resolve, pollDelay(attempt)));
        current = await fetchTrace(current.id);
      }
      if (!alive.current) return;
      setQuota(current.quota);
      const trace = current.status === "DONE" ? parseTrace(current.trace) : null;
      if (!trace) {
        setShown(null);
        setNotice(current.error === "time" ? text.notes.time : text.failed);
        return;
      }
      setShown({ trace, code: ran });
      setIndex(0);
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof ApiError && error.status === 401) setBlock("guest");
      else if (error instanceof ApiError && error.code === "pro_required") setBlock("quota");
      else if (error instanceof ApiError && error.status === 429) setNotice(text.rateLimited(error.retryAfter ?? 10));
      else if (error instanceof ApiError && error.status === 503) setNotice(text.offline);
      else setNotice(text.failed);
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const hasSteps = steps.length > 0 && !busy;
  const end = active && step?.kind === "end" ? active : null;
  const endNote = end ? (end.status === "error" && end.error ? text.notes.error(end.error.type, end.error.message, end.error.line) : end.status === "limit" ? text.notes.limit : end.status === "time" ? text.notes.time : end.status === "exit" ? text.notes.exit : null) : null;
  const said = busy ? null : notice ? notice : isStale ? text.stale : active?.status === "compile" ? text.compile : active?.status === "nomain" ? text.notes.nomain : endNote ? endNote : step ? sentence(before, step, text.say) : null;
  const tone = notice || active?.status === "compile" || end?.status === "error" ? "error" : isStale || active?.status === "nomain" || endNote ? "note" : undefined;
  const pending = busy && busy !== "starting" ? busy : null;

  return (
    <section aria-labelledby="trace-title" className="ts">
      <div className="ts-in">
        <StageTitle id="trace-title" title={text.title} lead={text.lead} />
        <div className="ts-chips" role="group" aria-label={text.samples}>
          <span className="ts-chips-label">{text.samples}</span>
          {samples.map((item) => (
            <button key={item.id} type="button" className="ts-chip" aria-pressed={sample?.id === item.id} onClick={() => load(item.code, item.stdin, item.trace)}>
              {text.sampleNames[item.id]}
            </button>
          ))}
          <button type="button" className="ts-chip" aria-pressed={!sample} onClick={() => sample && openMine()}>
            {text.mine}
          </button>
        </div>
        <div className="ts-grid">
          <div className="ts-card">
            <div className="ts-head">
              <span className="ts-file">{active?.file ?? text.file}</span>
              <span className="flex-1" />
              <Button type="button" variant={hasSteps ? "outline" : "default"} onClick={() => void run()} disabled={busy !== null || !code.trim()} aria-busy={busy !== null}>
                {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <StepForward />}
                {shown && !isStale ? text.rerun : text.run}
              </Button>
            </div>
            <div className="ts-editor">
              <JavaEditor key={editorKey} ref={editor} fill initialValue={code} onChange={setCode} onRun={() => void run()} diagnostics={diagnostics} label={text.editorLabel} indent={2} onReady={() => setReady((value) => value + 1)} />
            </div>
            <div className="ts-stdin">
              <label htmlFor="trace-stdin">{text.stdin}</label>
              <p>{text.stdinHint}</p>
              <Textarea id="trace-stdin" value={stdin} onChange={(event) => setStdin(event.target.value)} placeholder={text.stdinPlaceholder} spellCheck={false} maxLength={4000} />
            </div>
            <p className="ts-foot">
              {text.plainJava}
              {quota && quota.limit > 0 && <strong> {text.quota(quota.remaining)}.</strong>}
            </p>
          </div>
          <div
            className="ts-card ts-panel"
            onKeyDown={(event) => {
              if (!hasSteps || (event.key !== "ArrowRight" && event.key !== "ArrowLeft") || (event.target as HTMLElement).tagName === "INPUT") return;
              event.preventDefault();
              go(index + (event.key === "ArrowRight" ? 1 : -1));
            }}
          >
            <p className="ts-say" data-tone={tone} aria-live="polite">
              {pending ? (
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Clock className="size-4" aria-hidden="true" />
                  {pending.status === "QUEUED" ? text.queued(pending.queuePosition) : text.running}
                </span>
              ) : busy ? (
                <span className="text-muted-foreground">{text.running}</span>
              ) : (
                (said ?? <span className="text-muted-foreground">{text.idle}</span>)
              )}
            </p>
            <div className="ts-memory" tabIndex={0} role="group" aria-label={`${text.stack}, ${text.heap}`}>
              {block === "guest" ? (
                <div className="ts-state">
                  <h2>{text.guestTitle}</h2>
                  <p>{text.guestBody}</p>
                  <div className="ts-state-actions">
                    <Button asChild>
                      <Link href={withNextHref(localePath(locale, "/signup/"), pathname)}>{text.signUp}</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link href={withNextHref(localePath(locale, "/login/"), pathname)}>{text.signIn}</Link>
                    </Button>
                  </div>
                </div>
              ) : block === "quota" ? (
                <div className="ts-state">
                  <p>{text.quotaOut(quota?.limit || 5)}</p>
                  <div className="ts-state-actions">
                    <Button asChild>
                      <Link href={localePath(locale, "/pro/")}>{text.seePro}</Link>
                    </Button>
                  </div>
                </div>
              ) : busy ? (
                <div className="coderun-progress h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  <span />
                </div>
              ) : active?.status === "compile" ? (
                <ul className="ts-errors">
                  {(active.errors ?? []).map((item, at) => (
                    <li key={at}>
                      <button type="button" onClick={() => editor.current?.focusLine(item.line)}>
                        <span>{text.line(item.line)}</span>
                        <span>{item.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : step ? (
                <Memory text={text} step={step} changed={changed} />
              ) : null}
            </div>
            <div className="ts-out" data-empty={!step?.out || undefined}>
              <p>{text.output}</p>
              <pre>{step?.out ? step.out.trimEnd() : text.nothing}</pre>
            </div>
            <div className="ts-bar">
              <Button type="button" variant="outline" size="icon" onClick={() => go(index - 1)} disabled={!hasSteps || index === 0} aria-label={text.prev}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button type="button" variant={hasSteps ? "default" : "outline"} onClick={() => (isLast ? go(0) : go(index + 1))} disabled={!hasSteps} className="ts-next">
                {isLast && hasSteps ? text.restart : text.next}
                {isLast && hasSteps ? <RotateCcw aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
              </Button>
              <Button type="button" variant="outline" size="icon" onClick={() => (isPlaying ? setPlaying(false) : (isLast && setIndex(0), setPlaying(true)))} disabled={!hasSteps || steps.length < 2} aria-label={isPlaying ? text.pause : text.play} aria-pressed={isPlaying}>
                {isPlaying ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              </Button>
              <input type="range" className="ts-range" min={0} max={Math.max(1, steps.length - 1)} value={hasSteps ? index : 0} disabled={!hasSteps} onChange={(event) => go(Number(event.target.value))} aria-label={text.slider} aria-valuetext={text.step(index + 1, steps.length)} style={{ "--at": `${hasSteps && steps.length > 1 ? (index / (steps.length - 1)) * 100 : 0}%` } as CSSProperties} />
              <p className="ts-count">{hasSteps ? text.step(Math.min(index, steps.length - 1) + 1, steps.length) : text.step(0, 0)}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
