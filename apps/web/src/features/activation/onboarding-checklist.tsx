"use client";

import { ArrowRight, Check, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { STARTERS } from "./onboarding";
import { activationStrings, TRY_PRO_PATH } from "./strings";
import { useChecklist } from "./use-checklist";
import { dismissOnboarding } from "./use-onboarding";

export const CHECKLIST_ID = "bat-dau";

// Bảng "Bắt đầu với SteelReed" ở đầu Hôm nay (thành viên mới, 7 ngày đầu): ba hàng kẻ như bảng Hôm nay, mỗi hàng
// một việc với link tới mục khởi đầu. Xong cả ba: một dòng mừng + "Thử Pro miễn phí"; đóng thì ẩn hẳn (API nhớ).
export function OnboardingChecklist({ locale }: { locale: Locale }) {
  const text = activationStrings(locale);
  const view = useChecklist();
  if (!view.isShown) return null;
  const percent = Math.round((view.done / view.total) * 100);

  return (
    <section id={CHECKLIST_ID} aria-labelledby="onboarding-title" className="mt-8 scroll-mt-20 border border-border bg-card">
      <header className="flex items-start gap-4 px-5 pt-5 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id="onboarding-title" className="text-subhead text-foreground">
            {view.isComplete ? text.completeTitle : text.title}
          </h2>
          <p className="mt-1 text-desc text-muted-foreground">{view.isComplete ? text.completeBody : text.lead}</p>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground" aria-label={view.isComplete ? text.close : text.dismiss} title={view.isComplete ? text.close : text.dismiss} onClick={dismissOnboarding}>
          <X />
        </Button>
      </header>
      <div className="mt-4 flex items-center gap-3 px-5 sm:px-6">
        <span className="h-1 flex-1 bg-border" aria-hidden="true">
          <span className="block h-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
        </span>
        <span className="text-meta font-semibold text-muted-foreground tabular-nums">{text.progress(view.done, view.total)}</span>
      </div>
      {view.isComplete ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border px-5 py-4 sm:px-6">
          <Button asChild>
            <Link href={localePath(locale, TRY_PRO_PATH)} onClick={dismissOnboarding}>
              {text.tryPro}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      ) : (
        <ol className="mt-5 border-t border-border">
          {view.steps.map((step, index) => {
            const copy = text.steps[step.key];
            const isNext = step.key === view.next;
            return (
              <li key={step.key} className="border-b border-border last:border-b-0">
                <Link
                  href={localePath(locale, STARTERS[step.key])}
                  prefetch={false}
                  className="group grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 px-5 py-4 transition-colors hover:bg-item-hover sm:grid-cols-[1.75rem_minmax(0,1fr)_auto] sm:items-center sm:px-6"
                >
                  <span
                    className={cn("mt-0.5 flex size-7 items-center justify-center border text-meta font-semibold tabular-nums sm:mt-0", step.isDone ? "border-success bg-success text-white" : isNext ? "border-primary text-primary" : "border-border-strong text-muted-foreground")}
                    aria-hidden="true"
                  >
                    {step.isDone ? <Check className="size-4" strokeWidth={3} /> : index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-item", step.isDone ? "text-muted-foreground line-through decoration-border-strong" : "text-foreground")}>{copy.title}</span>
                    {!step.isDone && <span className="mt-0.5 block text-desc text-muted-foreground">{copy.body}</span>}
                    <span className="sr-only">{step.isDone ? text.done : ""}</span>
                  </span>
                  <span className={cn("col-start-2 mt-2 inline-flex items-center gap-1.5 text-ui font-semibold sm:col-start-3 sm:mt-0", step.isDone ? "text-muted-foreground" : "text-primary")}>
                    {step.isDone ? text.again : text.start}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
