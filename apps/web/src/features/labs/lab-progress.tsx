"use client";

import { Check } from "lucide-react";
import { setLabStep } from "@/features/progress/store";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { labStrings } from "./strings";

// Số bước đã tick của một bài tập (kho tiến độ, khoá `labs[slug]` giống bản cũ).
export function LabCount({ locale, slug, total, className }: { locale: Locale; slug: string; total: number; className?: string }) {
  const format = labStrings(locale).steps;
  const store = useProgress();
  const isHydrated = useHydrated();
  const done = isHydrated ? (store.labs?.[slug]?.length ?? 0) : 0;
  return <span className={cn(done >= total && total > 0 && "text-success", className)}>{format(Math.min(done, total), total)}</span>;
}

// Danh sách bước có ô tick; bước là HTML dựng sẵn trên server.
export function LabChecklist({ locale, slug, steps }: { locale: Locale; slug: string; steps: string[] }) {
  const text = labStrings(locale);
  const format = text.steps;
  const store = useProgress();
  const isHydrated = useHydrated();
  const done = new Set(isHydrated ? (store.labs?.[slug] ?? []) : []);
  return (
    <section aria-labelledby="lab-steps">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="lab-steps" className="text-subhead text-foreground">
          {text.checklist}
        </h2>
        <span className="shrink-0 text-ui text-muted-foreground tabular-nums">{format(done.size, steps.length)}</span>
      </div>
      <p className="mt-1 text-desc text-muted-foreground">{text.checklistLead}</p>
      <ol className="mt-3 border-t border-border">
        {steps.map((step, index) => {
          const isDone = done.has(index);
          return (
            <li key={index} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2 border-b border-border py-2.5 sm:pr-2">
              <label className="flex size-10 cursor-pointer items-center justify-center" title={`${index + 1}`}>
                <input type="checkbox" className="peer sr-only" checked={isDone} disabled={!isHydrated} onChange={(event) => setLabStep(slug, index, event.target.checked)} aria-labelledby={`lab-step-${index}`} />
                <span aria-hidden="true" className={cn("flex size-5 items-center justify-center border transition-colors peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50", isDone ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-card")}>
                  {isDone && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </label>
              <div id={`lab-step-${index}`} className={cn("prose lab-step min-w-0 max-w-none pt-2", isDone && "opacity-60")} dangerouslySetInnerHTML={{ __html: step }} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}
