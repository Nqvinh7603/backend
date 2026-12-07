"use client";

import { ArrowRight, Check, CircleAlert, CircleSlash, X } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CategoryTag, CodeWindow, RichText, StatusLabel } from "./parts";
import type { ReviewStrings } from "./strings";
import type { GradedIssue, GradedReview, IssueLocation } from "./types";

// Điểm và bốn con số của lần nộp: rail bên phải (desktop) và đầu cột chính (điện thoại).
export function ScoreSummary({ result, t, className }: { result: GradedReview; t: ReviewStrings; className?: string }) {
  const stats = [
    { key: "found", label: t.stats.found, value: result.found, icon: Check, tone: "text-success" },
    { key: "partial", label: t.stats.partial, value: result.partial, icon: CircleAlert, tone: "text-warning" },
    { key: "missed", label: t.stats.missed, value: result.missed, icon: X, tone: "text-destructive" },
    { key: "falsePositives", label: t.stats.falsePositives, value: result.falsePositives, icon: CircleSlash, tone: "text-muted-foreground" },
  ];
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
      <p className="mt-3 text-meta text-muted-foreground">{t.bestAttempts(result.best, result.attempts)}</p>
    </div>
  );
}

function locationLabel(location: IssueLocation) {
  const name = location.file.split("/").pop();
  return location.from === location.to ? `${name}:${location.from}` : `${name}:${location.from}–${location.to}`;
}

// Từng lỗi đã cài: trạng thái, loại, vị trí (bấm để nhảy tới dòng trong diff), giải thích, bản sửa, câu phỏng vấn liên quan.
export function IssueCards({ result, t, locale, onLocate }: { result: GradedReview; t: ReviewStrings; locale: Locale; onLocate: (location: IssueLocation) => void }) {
  return (
    <section aria-labelledby="review-results-title" className="scroll-mt-24" id="review-results">
      <h2 id="review-results-title" className="text-heading text-foreground">
        {t.resultsTitle}
      </h2>
      <p className="mt-2 text-desc text-muted-foreground">{t.rules}</p>
      <ol className="mt-6 divide-y divide-border border-y border-border">
        {result.issues.map((issue, index) => (
          <IssueCard key={issue.id} issue={issue} index={index} t={t} locale={locale} onLocate={onLocate} />
        ))}
      </ol>
    </section>
  );
}

function IssueCard({ issue, index, t, locale, onLocate }: { issue: GradedIssue; index: number; t: ReviewStrings; locale: Locale; onLocate: (location: IssueLocation) => void }) {
  return (
    <li id={`issue-${issue.id}`} className="scroll-mt-24 py-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-mono text-meta text-muted-foreground tabular-nums">{String(index + 1).padStart(2, "0")}</span>
        <StatusLabel status={issue.status} t={t} />
        <CategoryTag category={issue.category} t={t} />
      </div>
      <h3 className="mt-2 text-subhead text-foreground">{issue.title[locale]}</h3>
      {issue.status === "PARTIAL" && issue.yourCategory && (
        <p className="mt-1 text-desc text-muted-foreground">
          {t.youTagged(t.categories[issue.yourCategory])}
          <span className="mx-2" aria-hidden="true">
            →
          </span>
          {t.expected(issue.categories.map((c) => t.categories[c]).join(" / "))}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {issue.locations.map((location) => (
          <button key={`${location.file}:${location.from}`} type="button" onClick={() => onLocate(location)} className="inline-flex min-h-6 cursor-pointer items-center gap-1 font-mono text-meta font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            {locationLabel(location)}
            <span className="sr-only">: {t.showInDiff}</span>
          </button>
        ))}
      </div>
      <RichText text={issue.explanation[locale]} className="mt-4 max-w-[72ch]" />
      <h4 className="mt-5 mb-2 text-label text-muted-foreground">{t.fixTitle}</h4>
      <CodeWindow code={issue.fix} file={issue.fixFile} language={issue.fixFile.endsWith(".yml") ? "yaml" : "java"} t={t} />
      {issue.related.length > 0 && (
        <>
          <h4 className="mt-5 mb-1 text-label text-muted-foreground">{t.related}</h4>
          <ul>
            {issue.related.map((q) => (
              <li key={q.ref}>
                <Link href={localePath(locale, `/interview/${q.ref}/`)} className="group inline-flex min-h-8 items-start gap-1.5 py-1 text-desc font-medium text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                  <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                  {q.title[locale]}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </li>
  );
}
