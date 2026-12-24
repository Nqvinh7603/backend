"use client";

import { Check, ChevronRight, CircleAlert, LoaderCircle, X } from "lucide-react";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { IncidentStrings } from "./strings";
import { HARNESS_PATH, type LabDetail, type LabDiagnostic, type Verification } from "./types";
import "@/features/coderun/coderun.css";

export type VerifyNotice = { tone: "info" | "error"; text: string } | null;

// Kết quả lần kiểm chứng gần nhất: đang chờ (vị trí trong hàng) / đang chạy, lỗi biên dịch (bấm để nhảy tới dòng trong
// editor), rồi từng bài kiểm chứng của bài (tên lấy từ lab, ✓ / ✗, chi tiết, output gập).
export function VerifyPanel({ lab, run, notice, isBusy, t, locale, onLocate }: { lab: LabDetail; run: Verification | null; notice: VerifyNotice; isBusy: boolean; t: IncidentStrings; locale: Locale; onLocate: (diagnostic: LabDiagnostic) => void }) {
  const result = run?.result ?? null;
  const pending = run && (run.status === "QUEUED" || run.status === "RUNNING") ? run : null;
  return (
    <section aria-labelledby="verify-title" className="overflow-clip rounded-2xl border border-border bg-card">
      <header className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2">
        <h2 id="verify-title" className="text-ui font-semibold text-foreground">
          {t.verifyTitle}
        </h2>
        {run && <span className="text-meta text-muted-foreground">{t.runs(run.attempt.verifyRuns)}</span>}
      </header>
      <div className="px-4 py-4" aria-live="polite">
        {notice && (
          <p role={notice.tone === "error" ? "alert" : "status"} className={cn("mb-3 flex items-start gap-2 text-desc", notice.tone === "error" ? "text-destructive" : "text-foreground")}>
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {notice.text}
          </p>
        )}
        {(pending || (isBusy && !run)) && (
          <div>
            <div className="coderun-progress h-0.5 w-full overflow-hidden rounded-full bg-border" aria-hidden="true">
              <span />
            </div>
            <p className="mt-2 flex items-center gap-2 text-desc text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {pending?.status === "QUEUED" ? t.queued(pending.position) : t.running}
            </p>
          </div>
        )}
        {run?.status === "FAILED" && !result && <p className="text-desc text-destructive">{run.error ? `${t.runFailed} (${run.error})` : t.runFailed}</p>}
        {!run && !isBusy && !notice && <p className="text-desc text-muted-foreground">{t.verifyEmpty}</p>}
        {result && !pending && (
          <>
            {!result.compiled || result.diagnostics.length > 0 ? (
              <div className="mb-4">
                <p className="flex items-center gap-2 text-ui font-semibold text-destructive">
                  <X className="size-4" aria-hidden="true" />
                  {t.compileError}
                </p>
                <ul className="mt-2 divide-y divide-border border-y border-border">
                  {result.diagnostics.map((d, i) => (
                    <li key={i}>
                      {d.path === HARNESS_PATH ? (
                        <div className="py-2 text-desc">
                          <p className="font-mono text-meta text-muted-foreground">{t.harness}</p>
                          <p className="text-foreground">{d.message}</p>
                          <p className="mt-1 text-meta text-muted-foreground">{t.harnessNote}</p>
                        </div>
                      ) : (
                        <button type="button" onClick={() => onLocate(d)} className="flex w-full cursor-pointer items-start gap-3 py-2 text-left hover:bg-item-hover focus-visible:outline-2 focus-visible:outline-ring">
                          <span className="shrink-0 font-mono text-meta font-medium text-primary">
                            {d.path.split("/").pop()}:{d.line}
                          </span>
                          <span className="min-w-0 text-desc text-foreground">{d.message}</span>
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {result.diagnostics.length === 0 && result.compileOutput && <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-muted p-3 font-mono text-meta whitespace-pre-wrap text-foreground">{result.compileOutput}</pre>}
              </div>
            ) : (
              <p className={cn("mb-3 flex items-center gap-2 text-ui font-semibold", result.fixed ? "text-success" : "text-foreground")}>
                {result.fixed ? <Check className="size-4" aria-hidden="true" /> : <CircleAlert className="size-4 text-warning" aria-hidden="true" />}
                {result.fixed ? t.fixedBanner : t.notFixed(result.checks.filter((c) => c.passed).length, result.checks.length)}
              </p>
            )}
            {result.checks.length > 0 && (
              <ol className="divide-y divide-border border-y border-border">
                {lab.checks.map((check) => {
                  const outcome = result.checks.find((c) => c.id === check.id);
                  return outcome ? <CheckRow key={check.id} title={check.title[locale]} outcome={outcome} t={t} /> : null;
                })}
              </ol>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function CheckRow({ title, outcome, t }: { title: string; outcome: { passed: boolean; detail: string; output: string; timeMs: number }; t: IncidentStrings }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md", outcome.passed ? "bg-success-bg text-success" : "bg-destructive/12 text-destructive")}>
          {outcome.passed ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
          <span className="sr-only">{outcome.passed ? t.passed : t.failed}</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-desc font-medium text-foreground">{title}</p>
          {outcome.detail && <p className="mt-1 text-desc text-muted-foreground">{outcome.detail}</p>}
          {outcome.output && (
            <button type="button" onClick={() => setOpen((open) => !open)} aria-expanded={isOpen} className="mt-1 inline-flex min-h-6 cursor-pointer items-center gap-1 text-meta font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              <ChevronRight className={cn("size-3.5 transition-transform motion-reduce:transition-none", isOpen && "rotate-90")} aria-hidden="true" />
              {t.output}
            </button>
          )}
          {isOpen && <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-muted p-3 font-mono text-meta whitespace-pre text-foreground">{outcome.output}</pre>}
        </div>
        <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{t.ms(outcome.timeMs)}</span>
      </div>
    </li>
  );
}
