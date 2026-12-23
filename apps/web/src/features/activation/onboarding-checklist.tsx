"use client";

import { ArrowRight, Check, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { STARTERS } from "./onboarding";
import { starterPath } from "./welcome";
import { activationStrings, TRY_PRO_PATH } from "./strings";
import { useChecklist } from "./use-checklist";
import { dismissOnboarding } from "./use-onboarding";

export const CHECKLIST_ID = "bat-dau";

// Thẻ "Bắt đầu với SteelReed" ở ĐẦU trang Hôm nay (thành viên mới, 7 ngày đầu; 05/12/2026 đưa lên trên cùng vì ~70% người mới
// đăng ký xong không làm gì). Khung viền navy để nổi hơn các bảng kẻ tóc bên dưới. Ba hàng, mỗi hàng một việc:
//   bước hiện tại   nền nhạt + vạch trái navy, mô tả đầy đủ, và NÚT CHÍNH DUY NHẤT của thẻ ("Bắt đầu")
//   bước chưa tới   chỉ tên việc, chữ nhạt, cả hàng vẫn bấm được
//   bước đã xong    dấu tích, gạch ngang, "Xem lại"
// Link theo level chọn ở bước chào mừng (welcome.ts), chưa chọn thì mục mặc định. Xong cả ba: một dòng mừng + "Thử Pro
// miễn phí" (nút chính duy nhất); đóng thì ẩn hẳn (API nhớ).
export function OnboardingChecklist({ locale }: { locale: Locale }) {
  const text = activationStrings(locale);
  const view = useChecklist();
  if (!view.isShown) return null;
  const percent = Math.round((view.done / view.total) * 100);

  return (
    <section id={CHECKLIST_ID} aria-labelledby="onboarding-title" className="mb-8 scroll-mt-20 overflow-clip rounded-2xl border border-primary bg-card">
      <header className="flex items-start gap-4 px-5 pt-5 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-meta font-semibold text-primary">{text.kicker}</p>
          <h2 id="onboarding-title" className="mt-1 text-subhead text-foreground">
            {view.isComplete ? text.completeTitle : text.title}
          </h2>
          <p className="mt-1 text-desc text-muted-foreground">{view.isComplete ? text.completeBody : text.lead}</p>
        </div>
        <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground" aria-label={view.isComplete ? text.close : text.dismiss} title={view.isComplete ? text.close : text.dismiss} onClick={dismissOnboarding}>
          <X />
        </Button>
      </header>
      <div className="mt-4 flex items-center gap-3 px-5 sm:px-6">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <span className="block h-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
        </span>
        <span className="text-meta font-semibold text-foreground tabular-nums">{text.progress(view.done, view.total)}</span>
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
            const href = localePath(locale, starterPath(step.key, view.level, STARTERS));
            const isNext = step.key === view.next;
            if (isNext) {
              return (
                <li key={step.key} aria-current="step" className="border-b border-border bg-primary/5 last:border-b-0">
                  <div className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 px-5 py-4 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto] sm:items-center sm:px-6">
                    <span className="mt-0.5 flex size-7 items-center justify-center rounded-md bg-primary text-meta font-semibold text-primary-foreground tabular-nums sm:mt-0" aria-hidden="true">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-item text-foreground">{copy.title}</span>
                      <span className="mt-0.5 block text-desc text-muted-foreground">{copy.body}</span>
                    </span>
                    <Button asChild className="col-start-2 mt-3 justify-self-start sm:col-start-3 sm:mt-0">
                      <Link href={href} prefetch={false}>
                        {text.start}
                        <ArrowRight />
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            }
            return (
              <li key={step.key} className="border-b border-border last:border-b-0">
                <Link
                  href={href}
                  prefetch={false}
                  className="group grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-3 transition-colors hover:bg-item-hover sm:px-6"
                >
                  <span
                    className={cn("flex size-7 items-center justify-center rounded-md border text-meta font-semibold tabular-nums", step.isDone ? "border-success bg-success text-white" : "border-border-strong text-muted-foreground")}
                    aria-hidden="true"
                  >
                    {step.isDone ? <Check className="size-4" strokeWidth={3} /> : index + 1}
                  </span>
                  <span className={cn("min-w-0 text-ui", step.isDone ? "text-muted-foreground line-through decoration-border-strong" : "text-foreground")}>
                    {copy.title}
                    <span className="sr-only">{step.isDone ? ` (${text.done})` : ""}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-meta font-semibold text-muted-foreground group-hover:text-foreground">
                    {step.isDone ? text.again : text.later}
                    <ArrowRight className="size-3.5" />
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
