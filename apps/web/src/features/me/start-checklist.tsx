"use client";

import { useEffect, useRef } from "react";
import { CHECKLIST_ID, OnboardingChecklist } from "@/features/activation/onboarding-checklist";
import { useChecklist } from "@/features/activation/use-checklist";
import type { Locale } from "@/lib/i18n";

// Danh sách "Bắt đầu" (7 ngày đầu) ở trang Tiến độ, dưới các số liệu để không đẩy chúng xuống khi API trả lời. Ô "Bắt đầu 1/3" ở
// sidebar dẫn tới đây bằng #bat-dau; lúc trình duyệt tìm neo thì bảng chưa có, nên tự cuộn tới khi bảng hiện.
export function StartChecklist({ locale }: { locale: Locale }) {
  const { isShown } = useChecklist();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isShown && window.location.hash === `#${CHECKLIST_ID}`) ref.current?.scrollIntoView({ block: "start" });
  }, [isShown]);
  if (!isShown) return null;
  return (
    <div ref={ref} className="mt-8 scroll-mt-20">
      <OnboardingChecklist locale={locale} />
    </div>
  );
}
