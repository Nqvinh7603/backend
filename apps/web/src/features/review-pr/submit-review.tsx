"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ReviewStrings } from "./strings";
import { MAX_SUMMARY, type ReviewDecision } from "./types";

const DECISIONS: ReviewDecision[] = ["REQUEST_CHANGES", "APPROVE"];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  t: ReviewStrings;
  comments: number;
  summary: string;
  onSummaryChange: (summary: string) => void;
  decision: ReviewDecision | null;
  onDecisionChange: (decision: ReviewDecision) => void;
  isSubmitting: boolean;
  hasError: boolean;
  onSubmit: () => void;
};

// "Finish your review" như GitHub: tóm tắt cho tác giả, rồi Approve hoặc Request changes (bắt buộc chọn), rồi nộp.
// Ctrl / ⌘ + Enter nộp ngay trong hộp này. Nháp tóm tắt và quyết định do màn review giữ (đóng mở không mất).
export function SubmitReviewDialog({ open, onOpenChange, t, comments, summary, onSummaryChange, decision, onDecisionChange, isSubmitting, hasError, onSubmit }: Props) {
  const id = useId();
  const [showNeedDecision, setShowNeedDecision] = useState(false);

  function submit() {
    if (!decision) {
      setShowNeedDecision(true);
      return;
    }
    onSubmit();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setShowNeedDecision(false);
        onOpenChange(next);
      }}
    >
      <DialogContent onKeyDown={onKeyDown} className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t.finishReview}</DialogTitle>
          <DialogDescription>{comments === 0 ? t.emptyWarning : t.commentCount(comments)}</DialogDescription>
        </DialogHeader>
        <div>
          <label htmlFor={`${id}-summary`} className="mb-1.5 block text-label text-muted-foreground">
            {t.summaryLabel}
          </label>
          <Textarea id={`${id}-summary`} value={summary} onChange={(event) => onSummaryChange(event.target.value)} maxLength={MAX_SUMMARY} rows={4} placeholder={t.summaryPlaceholder} className="min-h-24 bg-card text-base md:text-ui" />
        </div>
        <fieldset aria-describedby={showNeedDecision && !decision ? `${id}-need` : undefined}>
          <legend className="mb-2 text-label text-muted-foreground">{t.decisionLabel}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {DECISIONS.map((value) => (
              <label
                key={value}
                className={cn(
                  "flex min-h-14 cursor-pointer items-start gap-2.5 border px-3 py-2.5 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring motion-reduce:transition-none",
                  decision === value ? "border-primary bg-diff-selected" : "border-border hover:bg-item-hover",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-decision`}
                  value={value}
                  checked={decision === value}
                  onChange={() => {
                    onDecisionChange(value);
                    setShowNeedDecision(false);
                  }}
                  className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="min-w-0">
                  <span className="block text-ui font-semibold text-foreground">{t.decisions[value]}</span>
                  <span className="mt-0.5 block text-meta text-muted-foreground">{t.decisionHints[value]}</span>
                </span>
              </label>
            ))}
          </div>
          {showNeedDecision && !decision && (
            <p id={`${id}-need`} role="alert" className="mt-2 text-meta text-destructive">
              {t.needDecision}
            </p>
          )}
        </fieldset>
        {hasError && (
          <p role="alert" className="text-meta text-destructive">
            {t.submitError}
          </p>
        )}
        <DialogFooter className="items-center gap-2 sm:justify-between">
          <p className="hidden text-meta text-muted-foreground sm:block">{t.submitHint}</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {t.cancel}
            </Button>
            <Button onClick={submit} disabled={isSubmitting}>
              {isSubmitting ? t.submitting : t.submit}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
