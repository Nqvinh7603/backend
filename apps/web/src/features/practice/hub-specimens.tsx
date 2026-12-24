import type { ReactNode } from "react";
import { SCENES } from "@/features/system-map/scenes";
import { SystemMap } from "@/features/system-map/system-map";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { HubRowKey } from "./practice-hub-model";
import { practiceHubStrings } from "./practice-hub-strings";
import { AWS_SAMPLE, INCIDENT_SAMPLE, REVIEW_SAMPLE } from "./samples/content";

export type SpecimenData = {
  sql: { task: string; columns: string[] };
  java: { claim: string; code: string };
  // Tên vài bài đầu của MiniWallet.
  labs: string[];
};

// Một mẩu thật của từng loại bài, chỉ gồm phần khách đã xem được ở bài mẫu (đề, code ban đầu, số đo): không gợi ý, không lời giải.
export function HubSpecimen({ kind, locale, data }: { kind: HubRowKey; locale: Locale; data: SpecimenData }) {
  const text = practiceHubStrings(locale).specimen;
  switch (kind) {
    case "simulations":
      return (
        <Frame label={SCENES.redisDown.name[locale]}>
          <p className="px-4 pt-3 text-desc text-pretty text-foreground">{SCENES.redisDown.caption[locale]}</p>
          <SystemMap locale={locale} scene="redisDown" className="px-2 py-4 sm:p-4" />
        </Frame>
      );
    case "sql":
      return (
        <Frame label={text.task}>
          <p className="px-4 pt-3 text-desc text-pretty text-foreground">{data.sql.task}</p>
          <div className="overflow-x-auto p-4">
            <table className="w-full border border-border text-left font-mono text-meta">
              <thead>
                <tr className="border-b border-border bg-muted">
                  {data.sql.columns.map((column) => (
                    <th key={column} scope="col" className="px-3 py-2 font-semibold text-foreground">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={data.sql.columns.length} className="px-3 py-3 font-sans text-muted-foreground">
                    {text.sqlEmpty}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Frame>
      );
    case "java":
      return (
        <Frame label={text.aiSays}>
          <p className="border-b border-border px-4 py-3 text-desc text-pretty text-foreground">{data.java.claim}</p>
          <Code lines={data.java.code.split("\n").map((line) => ({ text: line }))} />
        </Frame>
      );
    case "aws":
      return (
        <Frame label={AWS_SAMPLE.slug}>
          <Code lines={AWS_SAMPLE.starter.trim().split("\n").slice(1).map((line) => ({ text: line, isMuted: line.startsWith("#") }))} />
          <ul className="border-t border-border px-4 py-3 text-desc text-foreground">
            {AWS_SAMPLE.checks.map((check) => (
              <li key={check.title.en} className="flex items-center gap-2.5 py-1">
                <span className={cn("size-2 shrink-0 rounded-full", check.passed ? "bg-success" : "border border-border-strong")} aria-hidden="true" />
                {check.title[locale]}
                <span className="ml-auto shrink-0 text-meta text-muted-foreground">{check.passed ? text.pass : text.notYet}</span>
              </li>
            ))}
          </ul>
        </Frame>
      );
    case "review":
      return (
        <Frame label={REVIEW_SAMPLE.file.split("/").at(-1)!}>
          <Code lines={REVIEW_SAMPLE.lines.slice(7, 18).map((line) => ({ text: `${line.kind === "ADD" ? "+" : " "}${line.text}`, isAdded: line.kind === "ADD" }))} />
        </Frame>
      );
    case "miniwallet":
      return (
        <Frame label={text.firstLabs}>
          <ol className="divide-y divide-border">
            {data.labs.map((lab, index) => (
              <li key={lab} className="flex gap-3 px-4 py-3 text-desc text-foreground">
                <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{index + 1}</span>
                <span className="min-w-0">{lab}</span>
              </li>
            ))}
          </ol>
        </Frame>
      );
    case "incident":
      return (
        <Frame label={`${INCIDENT_SAMPLE.service}, ${INCIDENT_SAMPLE.alertAt}`}>
          <p className="px-4 pt-3 text-desc text-pretty text-foreground">{INCIDENT_SAMPLE.symptom[locale]}</p>
          <div className="overflow-x-auto p-4">
            <table className="w-full border-t border-border text-right text-meta whitespace-nowrap tabular-nums">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <td />
                  {INCIDENT_SAMPLE.metrics.times.map((time) => (
                    <th key={time} scope="col" className="py-2 pl-3 font-medium">
                      {time}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {INCIDENT_SAMPLE.metrics.rows.map((row) => (
                  <tr key={row.label.en} className="border-b border-border">
                    <th scope="row" className="py-2 text-left font-medium text-foreground">
                      {row.label[locale]}
                    </th>
                    {row.values.map((value, index) => (
                      <td key={index} className="py-2 pl-3 text-foreground">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Frame>
      );
  }
}

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="m-0 min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <figcaption className="border-b border-border px-4 py-2 text-label text-muted-foreground wrap-anywhere">{label}</figcaption>
      {children}
    </figure>
  );
}

function Code({ lines }: { lines: { text: string; isAdded?: boolean; isMuted?: boolean }[] }) {
  return (
    <pre className="overflow-x-auto py-3 font-mono text-meta text-foreground" tabIndex={0}>
      <code className="block w-max min-w-full">
        {lines.map((line, index) => (
          <span key={index} className={cn("block px-4", line.isAdded && "bg-diff-add", line.isMuted && "text-muted-foreground")}>
            {line.text || " "}
          </span>
        ))}
      </code>
    </pre>
  );
}
