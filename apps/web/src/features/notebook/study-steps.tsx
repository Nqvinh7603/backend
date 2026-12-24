"use client";

import Link from "next/link";
import { useCurrentUser } from "@/features/auth/current-user";
import { cn } from "@/lib/utils";
import { canSeeNotebook } from "./gate";

export type StudyStepsProps = {
  labels: {
    label: string;
    notebook: string;
    recall: string;
    questions: string;
    hint: string;
  };
  notebookHref: string;
  recallHref: string;
  questionsHref: string;
  current: "notebook" | "recall" | "questions";
};

// Dải ba bước trên trang chủ đề Phỏng vấn: ① Sổ tay (5 phút) → ② Ôn nhanh → ③ Câu phỏng vấn; bước đang ở tô màu nhấn.
// Sổ tay chưa ra mắt: chỉ người qua cổng (cờ notebook của /api/me, cùng cổng ở proxy) thấy; HTML tĩnh không có dải này.
export function StudySteps(props: StudyStepsProps) {
  const { user } = useCurrentUser();
  if (!canSeeNotebook(user)) return null;
  return <StudyStepsView {...props} />;
}

export function StudyStepsView({ labels, notebookHref, recallHref, questionsHref, current }: StudyStepsProps) {
  const steps = [
    { key: "notebook", label: labels.notebook, href: notebookHref },
    { key: "recall", label: labels.recall, href: recallHref },
    { key: "questions", label: labels.questions, href: questionsHref },
  ] as const;
  return (
    <nav aria-label={labels.label} className="mt-4 rounded-2xl border border-border bg-card px-4 py-3 shadow-card sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-label text-muted-foreground">{labels.label}</p>
        <p className="text-meta text-muted-foreground">{labels.hint}</p>
      </div>
      <ol className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-0">
        {steps.map((step, index) => {
          const isCurrent = step.key === current;
          return (
            <li key={step.key} className="flex items-center sm:flex-1">
              <Link
                href={step.href}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "inline-flex min-h-10 flex-1 items-center gap-2.5 rounded-lg px-2 text-ui",
                  isCurrent ? "bg-primary-light font-semibold text-primary" : "text-nav-foreground hover:bg-item-hover hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-meta font-semibold tabular-nums",
                    isCurrent ? "border-primary bg-primary text-primary-foreground" : "border-border-strong",
                  )}
                >
                  {index + 1}
                </span>
                {step.label}
              </Link>
              {index < steps.length - 1 && (
                <span className="hidden px-2 text-muted-foreground sm:inline" aria-hidden>
                  →
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
