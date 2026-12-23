"use client";

import { ArrowRight, CircleCheck, Flag, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { elapsedSeconds, formatClock, SCORE_MAX } from "./console-model";
import { MarkdownView, SolutionDiff } from "./parts";
import type { IncidentStrings } from "./strings";
import type { LabDetail, LabResult } from "./types";
import { incidentLabsListHref } from "./gate";

// Màn kết quả sau khi đóng sự cố hay bỏ cuộc: điểm và bốn phần điểm (rail phải dính từ xl), postmortem, bản sửa mẫu
// (diff với code ban đầu), câu phỏng vấn liên quan, "Trực lại".
export function ResultView({ lab, result, t, locale, onRetry, isStarting }: { lab: LabDetail; result: LabResult; t: IncidentStrings; locale: Locale; onRetry: () => void; isStarting: boolean }) {
  const isResolved = result.attempt.status === "RESOLVED";
  const seconds = elapsedSeconds(result.attempt, 0, 0);
  const parts = (["rootCause", "fix", "time", "hints"] as const).map((key) => ({ key, label: t.breakdown[key], value: result.score[key], max: SCORE_MAX[key] }));

  const summary = (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className={cn("flex items-center gap-2 text-ui font-semibold", isResolved ? "text-success" : "text-muted-foreground")}>
        {isResolved ? <CircleCheck className="size-4" aria-hidden="true" /> : <Flag className="size-4" aria-hidden="true" />}
        {isResolved ? t.resolved : t.abandoned}
      </p>
      <p className="mt-3 text-label text-muted-foreground">{t.score}</p>
      <p className="tabular-nums" aria-live="polite">
        <span className="text-title text-foreground">{result.score.total}</span>
        <span className="text-lead text-muted-foreground">{t.of100}</span>
      </p>
      <dl className="mt-4 space-y-3">
        {parts.map((part) => (
          <div key={part.key}>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ui text-foreground">{part.label}</dt>
              <dd className="text-ui font-semibold text-foreground tabular-nums">
                {part.value}
                <span className="font-normal text-muted-foreground">/{part.max}</span>
              </dd>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              <div className="h-full bg-primary" style={{ width: `${(100 * part.value) / part.max}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-meta text-muted-foreground tabular-nums">
        {t.timeSpent(formatClock(seconds))}, {t.target(lab.minutes)}
      </p>
      <Button onClick={onRetry} disabled={isStarting} className="mt-5 h-12 w-full text-lead">
        <RotateCcw className="size-4" aria-hidden="true" />
        {isStarting ? t.acknowledging : t.tryAgain}
      </Button>
      <Button asChild variant="outline" className="mt-2 w-full">
        <Link href={incidentLabsListHref(locale)}>{t.backToList}</Link>
      </Button>
    </div>
  );

  return (
    <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-10">
        <div className="xl:hidden">{summary}</div>
        <section aria-labelledby="postmortem-title">
          <h2 id="postmortem-title" className="mb-4 text-heading text-foreground">
            {t.postmortem}
          </h2>
          <MarkdownView text={result.postmortem[locale]} t={t} />
        </section>
        <section aria-labelledby="fix-title">
          <h2 id="fix-title" className="text-heading text-foreground">
            {t.referenceFix}
          </h2>
          <p className="mt-1 mb-4 text-desc text-muted-foreground">{t.diffNote}</p>
          <div className="max-w-[72rem] space-y-4">
            {result.solution.map((file) => (
              <SolutionDiff key={file.path} path={file.path} before={lab.files.find((f) => f.path === file.path)?.content ?? null} after={file.content} t={t} />
            ))}
          </div>
        </section>
        {result.related.length > 0 && (
          <section aria-labelledby="related-title">
            <h2 id="related-title" className="text-subhead text-foreground">
              {t.related}
            </h2>
            <ul className="mt-2 divide-y divide-border border-y border-border">
              {result.related.map((q) => (
                <li key={q.ref}>
                  <Link href={localePath(locale, `/interview/${q.ref}/`)} className="group flex min-h-11 items-start gap-2 py-2.5 text-desc font-medium text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                    <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                    {q.title[locale]}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <aside className="hidden xl:sticky xl:top-20 xl:block">{summary}</aside>
    </div>
  );
}
