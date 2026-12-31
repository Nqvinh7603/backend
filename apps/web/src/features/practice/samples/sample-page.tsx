import { Check, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BackLink } from "@/components/back-link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import type { PracticeSample } from "@/features/access/gate";
import { withNextHref } from "@/features/auth/post-auth";
import { awsLabHref } from "@/features/aws-labs/gate";
import { StatementView } from "@/features/coderun/statement-view";
import { exerciseTabHref } from "@/features/practice/exercise-tabs";
import { KindHead } from "@/features/practice/kind-tile";
import type { HubRowKey } from "@/features/practice/practice-hub-model";
import { highlightLines } from "@/features/review-pr/highlight";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AWS_SAMPLE, INCIDENT_SAMPLE, REVIEW_SAMPLE, SAMPLE_MINUTES, SAMPLE_TITLES } from "./content";
import { FindingList } from "./finding-list";
import { RootCause } from "./root-cause";
import { sampleStrings } from "./strings";

const SAMPLE_KIND: Record<PracticeSample, HubRowKey> = { "review-pr": "review", "incident-labs": "incident", "aws-labs": "aws" };

// Một bài mẫu (/practice/sample/<loại>/): trang tĩnh, đọc và trả lời ngay trong trình duyệt, không gọi API. Cuối bài là lối
// sang bài thật: khách tới đăng ký rồi quay về đúng danh sách, thành viên mở thẳng danh sách.
export function SamplePage({ locale, kind }: { locale: Locale; kind: PracticeSample }) {
  const text = sampleStrings(locale);
  const real = kind === "aws-labs" ? awsLabHref(locale, AWS_SAMPLE.slug) : exerciseTabHref(locale, kind);
  const next = text.next[kind];
  return (
    <>
      <BackLink href={localePath(locale, "/practice/")} label={text.back} />
      <KindHead kind={SAMPLE_KIND[kind]}>
        <PageHeader title={SAMPLE_TITLES[kind][locale]} lead={text.lead[kind]}>
          <p className="mt-2 flex flex-wrap gap-x-3 text-desc text-muted-foreground">
            <span>{text.open}</span>
            <span className="tabular-nums">{text.minutes(SAMPLE_MINUTES[kind])}</span>
          </p>
        </PageHeader>
      </KindHead>
      {kind === "review-pr" ? <ReviewSample locale={locale} /> : kind === "incident-labs" ? <IncidentSample locale={locale} /> : <AwsSample locale={locale} />}
      <section aria-labelledby="sample-next" className="mt-10 rounded-3xl bg-primary-light p-6 sm:p-8">
        <h2 id="sample-next" className="text-subhead text-foreground">
          {next.title}
        </h2>
        <p className="mt-1 max-w-prose text-desc text-muted-foreground">{next.body}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild className="guest-only">
            <Link href={withNextHref(localePath(locale, "/signup/"), real)} prefetch={false}>
              {next.guest}
            </Link>
          </Button>
          <Button asChild className="hide-for-guests">
            <Link href={real} prefetch={false}>
              {next.member}
            </Link>
          </Button>
          <Link href={localePath(locale, "/practice/")} className="inline-flex min-h-10 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {text.other}
          </Link>
        </div>
      </section>
    </>
  );
}

function TwoColumns({ children }: { children: ReactNode }) {
  return <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:gap-10">{children}</div>;
}

function ReviewSample({ locale }: { locale: Locale }) {
  const text = sampleStrings(locale);
  const { file, body, lines, findings } = REVIEW_SAMPLE;
  const tokens = highlightLines(
    lines.map((line) => line.text),
    "java",
  );
  return (
    <TwoColumns>
      <section aria-labelledby="sample-diff" className="min-w-0">
        <h2 id="sample-diff" className="text-subhead text-foreground">
          {text.diff}
        </h2>
        <p className="mt-1 text-desc text-pretty text-muted-foreground">{body[locale]}</p>
        <figure className="mt-4 overflow-clip rounded-2xl border border-border bg-card shadow-card">
          <figcaption className="border-b border-border bg-muted px-3 py-2 font-mono text-meta text-foreground wrap-anywhere">{file}</figcaption>
          {/* Dòng dài cuộn ngang trong khung, trang không cuộn ngang. */}
          <div className="diff-code overflow-x-auto" tabIndex={0} role="region" aria-label={file}>
            <table className="w-full min-w-max border-collapse font-mono text-meta leading-5">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className={cn(line.kind === "ADD" && "bg-diff-add", line.kind === "DEL" && "bg-diff-del")}>
                    <td className="w-10 px-2 text-right text-muted-foreground tabular-nums select-none">{index + 1}</td>
                    <td className="w-4 text-center text-diff-add-fg select-none">{line.kind === "ADD" ? "+" : ""}</td>
                    <td className="pr-4 whitespace-pre text-foreground">
                      {tokens[index].map((token, position) => (
                        <span key={position} className={token.className || undefined}>
                          {token.text}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      </section>
      <section aria-labelledby="sample-findings" className="min-w-0">
        <h2 id="sample-findings" className="text-subhead text-foreground">
          {text.findings(findings.length)}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{text.findingsLead}</p>
        <FindingList locale={locale} findings={findings} />
      </section>
    </TwoColumns>
  );
}

const LEVEL_TONE: Record<string, string> = { ERROR: "text-destructive", WARN: "text-warning", INFO: "text-primary", DEBUG: "text-muted-foreground" };

function IncidentSample({ locale }: { locale: Locale }) {
  const text = sampleStrings(locale);
  const { severity, service, alertAt, symptom, change, metrics, logs } = INCIDENT_SAMPLE;
  const cell = "px-3 py-2 text-right font-mono text-meta text-foreground tabular-nums";
  return (
    <TwoColumns>
      <div className="min-w-0 space-y-8">
        <section aria-labelledby="sample-alert">
          <h2 id="sample-alert" className="text-subhead text-foreground">
            {text.alert}
          </h2>
          <div className="mt-3 rounded-2xl border border-border bg-card p-5 shadow-card">
            <p className="flex flex-wrap items-center gap-3 text-meta text-muted-foreground">
              <span className="inline-flex h-6 items-center rounded-md bg-warning-bg px-2 font-mono text-tag font-semibold text-warning">{severity}</span>
              <span className="font-mono">{service}</span>
              <span className="tabular-nums">{alertAt} UTC</span>
            </p>
            <p className="mt-3 text-lead text-pretty text-foreground">{symptom[locale]}</p>
            <p className="mt-2 text-desc text-pretty text-muted-foreground">{change[locale]}</p>
          </div>
        </section>
        <section aria-labelledby="sample-metrics">
          <h2 id="sample-metrics" className="text-subhead text-foreground">
            {text.metrics}
          </h2>
          <div className="mt-3 overflow-x-auto rounded-2xl border border-border bg-card shadow-card" tabIndex={0} role="region" aria-labelledby="sample-metrics">
            <table className="w-full min-w-max border-collapse">
              <thead>
                <tr className="border-b border-border text-meta text-muted-foreground">
                  <th scope="col" className="px-3 py-2 text-left font-medium">
                    {text.metric}
                  </th>
                  {metrics.times.map((time) => (
                    <th key={time} scope="col" className="px-3 py-2 text-right font-medium tabular-nums">
                      {time}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metrics.rows.map((row) => (
                  <tr key={row.label.en} className="border-b border-border last:border-b-0">
                    <th scope="row" className="px-3 py-2 text-left text-desc font-medium text-foreground">
                      {row.label[locale]}
                    </th>
                    {row.values.map((value, index) => (
                      <td key={metrics.times[index]} className={cell}>
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section aria-labelledby="sample-logs">
          <h2 id="sample-logs" className="text-subhead text-foreground">
            {text.logs}
          </h2>
          <ol className="mt-3 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card font-mono text-meta shadow-card">
            {logs.map((entry, index) => (
              <li key={index} className="grid gap-x-3 px-3 py-2 sm:grid-cols-[4.5rem_3.5rem_minmax(0,1fr)]">
                <span className="text-muted-foreground tabular-nums">{entry.time}</span>
                <span className={LEVEL_TONE[entry.level]}>{entry.level}</span>
                <span className="min-w-0 text-foreground wrap-anywhere">
                  <span className="text-muted-foreground">{entry.logger}</span> {entry.message}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <div className="min-w-0">
        <RootCause locale={locale} />
      </div>
    </TwoColumns>
  );
}

function AwsSample({ locale }: { locale: Locale }) {
  const text = sampleStrings(locale);
  return (
    <TwoColumns>
      <div className="min-w-0 space-y-8">
        <section aria-labelledby="sample-task">
          <h2 id="sample-task" className="text-subhead text-foreground">
            {text.task}
          </h2>
          <StatementView markdown={AWS_SAMPLE.task[locale]} className="mt-3 max-w-prose" />
        </section>
        <section aria-labelledby="sample-starter">
          <h2 id="sample-starter" className="text-subhead text-foreground">
            {text.starter}
          </h2>
          <pre className="mt-3 rounded-2xl border border-border bg-card p-5 shadow-card font-mono text-meta whitespace-pre-wrap text-foreground wrap-anywhere">{AWS_SAMPLE.starter.trimEnd()}</pre>
        </section>
      </div>
      <section aria-labelledby="sample-checks" className="min-w-0">
        <h2 id="sample-checks" className="text-subhead text-foreground">
          {text.checks}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{text.checksLead}</p>
        <ul className="mt-3 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
          {AWS_SAMPLE.checks.map((check) => (
            <li key={check.title.en} className="flex items-start gap-2.5 px-4 py-3 text-desc text-foreground">
              {check.passed ? <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> : <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />}
              <span className="min-w-0 flex-1">{check.title[locale]}</span>
              <span className="text-meta text-muted-foreground">{check.passed ? text.pass : text.fail}</span>
            </li>
          ))}
        </ul>
      </section>
    </TwoColumns>
  );
}
