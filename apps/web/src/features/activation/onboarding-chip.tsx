"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { localePath, type Locale } from "@/lib/i18n";
import { shouldCelebrate } from "./onboarding";
import { CHECKLIST_ID } from "./onboarding-checklist";
import { activationStrings, TRY_PRO_PATH } from "./strings";
import { useChecklist } from "./use-checklist";
import { dismissOnboarding } from "./use-onboarding";

// Ô nhỏ "Bắt đầu 1/3" ở đầu sidebar (thành viên mới): dẫn về bảng ở trang Tiến độ. Sidebar thu gọn: chỉ còn vòng tiến độ.
export function OnboardingChip({ locale }: { locale: Locale }) {
  const text = activationStrings(locale);
  const view = useChecklist();
  if (!view.isShown || view.isComplete) return null;
  return (
    <a
      href={`${localePath(locale, "/me/")}#${CHECKLIST_ID}`}
      aria-label={text.chipLabel(view.done, view.total)}
      title={text.chipLabel(view.done, view.total)}
      className="mb-3 flex h-10 items-center gap-3 border border-border bg-card px-3 text-ui transition-colors hover:bg-item-hover"
    >
      <span className="flex w-[17px] shrink-0 gap-0.5" aria-hidden="true">
        {view.steps.map((step) => (
          <span key={step.key} className={step.isDone ? "h-[17px] flex-1 bg-primary" : "h-[17px] flex-1 bg-border"} />
        ))}
      </span>
      <span className="shell-text flex-1 truncate font-semibold text-foreground">{text.chip}</span>
      <span className="shell-text text-meta font-semibold text-muted-foreground tabular-nums" aria-hidden="true">
        {view.done}/{view.total}
      </span>
    </a>
  );
}

// Mừng khi xong cả ba bước, ở bất kỳ trang nào (thường là trang mô phỏng hay bài code vừa xong bước cuối): một toast nhẹ
// kèm nút "Thử Pro miễn phí". Hiện một lần rồi ẩn danh sách (API nhớ), nên không lặp lại ở lần tải sau.
export function OnboardingCelebration({ locale }: { locale: Locale }) {
  const text = activationStrings(locale);
  const view = useChecklist();
  const router = useRouter();
  const isDone = useRef(false);
  const celebrate = shouldCelebrate(view, false);
  useEffect(() => {
    if (!celebrate || isDone.current) return;
    isDone.current = true;
    toast.success(text.toastTitle, {
      description: text.toastBody,
      duration: 12_000,
      action: { label: text.tryPro, onClick: () => router.push(localePath(locale, TRY_PRO_PATH)) },
    });
    dismissOnboarding();
  }, [celebrate, locale, router, text]);
  return null;
}
