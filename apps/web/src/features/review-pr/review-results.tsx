"use client";

import { Check, CircleAlert, CircleSlash, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CategoryTag, RichText, SeverityLabel, StatusLabel } from "./parts";
import { decisionFeedback, orderIssues } from "./review-model";
import type { ReviewStrings } from "./strings";
import type { GradedIssue, GradedReview, IssueLocation } from "./types";

// Điểm, bốn con số và nhận xét về quyết định (Approve / Request changes): rail phải (desktop) và đầu cột chính (điện thoại).
export function ScoreSummary({ result, t, className }: { result: GradedReview; t: ReviewStrings; className?: string }) {
  const stats = [
    { key: "found", label: t.stats.found, value: result.found, icon: Check, tone: "text-success" },
    { key: "partial", label: t.stats.partial, value: result.partial, icon: CircleAlert, tone: "text-warning" },
    { key: "missed", label: t.stats.missed, value: result.missed, icon: X, tone: "text-destructive" },
    { key: "falsePositives", label: t.stats.falsePositives, value: result.falsePositives, icon: CircleSlash, tone: "text-muted-foreground" },
  ];
  const feedback = decisionFeedback(result);
  return (
    <div className={className}>
      <p className="text-label text-muted-foreground">{t.score}</p>
      <p className="mt-1 tabular-nums" aria-live="polite">
        <span className="text-title font-bold text-foreground">{result.score}</span>
        <span className="text-lead text-muted-foreground">{t.of100}</span>
      </p>
      <dl className="mt-4 divide-y divide-border border-y border-border">
        {stats.map(({ key, label, value, icon: Icon, tone }) => (
          <div key={key} className="flex h-10 items-center gap-2">
            <Icon className={cn("size-4 shrink-0", tone)} aria-hidden="true" />
            <dt className="text-ui text-foreground">{label}</dt>
            <dd className="ml-auto text-ui font-semibold tabular-nums text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {feedback !== "none" && result.decision && (
        <p className={cn("mt-3 text-meta", feedback === "approved-blocker" ? "text-destructive" : "text-muted-foreground")}>
          {t.yourDecision(t.decisions[result.decision])} {feedback === "approved-blocker" ? t.decisionFeedback["approved-blocker"](result.decisionPenalty) : t.decisionFeedback[feedback]}
        </p>
      )}
      <p className="mt-3 text-meta text-muted-foreground">{t.bestAttempts(result.best, result.attempts)}</p>
    </div>
  );
}

// Bài review mẫu của senior cho cả PR, cạnh tóm tắt người học đã viết (để tự so). Chi tiết từng lỗi nằm trong diff.
export function SeniorReviewPanel({ result, summary, t, locale }: { result: GradedReview; summary: string; t: ReviewStrings; locale: Locale }) {
  return (
    <section aria-labelledby="senior-review-title" className="grid gap-px overflow-clip rounded-2xl border border-border bg-border md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div className="bg-card p-4">
        <h2 className="text-label text-muted-foreground">{t.yourSummary}</h2>
        {result.decision && <p className="mt-2 text-ui font-semibold text-foreground">{t.decisions[result.decision]}</p>}
        {summary.trim() ? <p className="mt-2 text-desc whitespace-pre-wrap text-foreground/85">{summary.trim()}</p> : <p className="mt-2 text-desc text-muted-foreground">{t.noSummary}</p>}
      </div>
      <div className="border-l-2 border-primary bg-card p-4">
        <h2 id="senior-review-title" className="text-label text-muted-foreground">
          {t.seniorReview}
        </h2>
        <RichText text={result.seniorReview[locale]} size="desc" className="mt-2" />
      </div>
    </section>
  );
}

function locationLabel(location: IssueLocation) {
  const name = location.file.split("/").pop();
  return location.from === location.to ? `${name}:${location.from}` : `${name}:${location.from}–${location.to}`;
}

// Danh sách lỗi đã cài, nặng trước, bỏ sót trước: trạng thái, mức độ, loại, tên, vị trí. Bấm để nhảy tới nhận xét mẫu
// nằm ngay dưới dòng lỗi trong diff (giải thích + bản sửa + câu phỏng vấn ở đó, không lặp lại ở đây).
export function IssueList({ result, t, locale, onOpen }: { result: GradedReview; t: ReviewStrings; locale: Locale; onOpen: (issue: GradedIssue, location: IssueLocation) => void }) {
  return (
    <section aria-labelledby="review-results-title" className="scroll-mt-24" id="review-results">
      <h2 id="review-results-title" className="text-heading text-foreground">
        {t.resultsTitle}
      </h2>
      <p className="mt-2 max-w-prose text-desc text-muted-foreground">
        {t.inlineExplained} {t.rules}
      </p>
      <ol className="mt-4 divide-y divide-border border-y border-border">
        {orderIssues(result.issues).map((issue) => (
          <li key={issue.id}>
            <button
              type="button"
              onClick={() => onOpen(issue, issue.locations[0])}
              className="group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3 text-left transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:px-2"
            >
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <StatusLabel status={issue.status} t={t} />
                  <SeverityLabel severity={issue.severity} t={t} />
                  <CategoryTag category={issue.category} t={t} />
                </span>
                <span className="mt-1 block text-ui font-semibold text-foreground group-hover:text-primary">{issue.title[locale]}</span>
              </span>
              <span className="pt-0.5 font-mono text-meta text-primary">
                {locationLabel(issue.locations[0])}
                <span className="sr-only">: {t.showInDiff}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
