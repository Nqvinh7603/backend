"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CategoryTag, SeverityLabel } from "@/features/review-pr/parts";
import { reviewStrings } from "@/features/review-pr/strings";
import type { Locale } from "@/lib/i18n";
import type { SampleFinding } from "./content";
import { sampleStrings } from "./strings";

// Nhận xét của PR mẫu: mỗi lỗi một dòng, mở theo ý người đọc (tự tìm trước, so sau).
export function FindingList({ locale, findings }: { locale: Locale; findings: SampleFinding[] }) {
  const text = sampleStrings(locale);
  const review = reviewStrings(locale);
  const [open, setOpen] = useState<readonly string[]>([]);
  return (
    <ol className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
      {findings.map((finding, index) => {
        const isOpen = open.includes(finding.id);
        const id = `finding-${finding.id}`;
        return (
          <li key={finding.id} className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="text-ui font-semibold text-foreground tabular-nums">{text.lines(finding.from, finding.to)}</p>
              <Button variant="outline" size="sm" aria-expanded={isOpen} aria-controls={id} onClick={() => setOpen(isOpen ? open.filter((item) => item !== finding.id) : [...open, finding.id])}>
                {isOpen ? text.hide : text.show(index + 1)}
              </Button>
            </div>
            <div id={id} hidden={!isOpen}>
              <p className="mt-3 text-item text-pretty text-foreground">{finding.title[locale]}</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <CategoryTag category={finding.category} t={review} />
                <SeverityLabel severity={finding.severity} t={review} />
              </div>
              <p className="mt-2 text-desc text-pretty text-foreground">{finding.why[locale]}</p>
              <p className="mt-3 text-label text-muted-foreground">{text.fix}</p>
              <pre className="mt-1 rounded-xl border border-border bg-muted p-3 font-mono text-meta whitespace-pre-wrap text-foreground wrap-anywhere">{finding.fix}</pre>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
