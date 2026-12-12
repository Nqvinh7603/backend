"use client";

import { Eye, MessageSquareWarning } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { openFeedback, setCompanionHidden, useCompanionState } from "./store";
import { companionStrings } from "./strings";

// Chân trang: "Góp ý & báo lỗi" (mở hộp, tab Góp ý) và, khi người xem đã ẩn Otto, "Hiện Otto" để mang về.
export function FooterFeedbackLinks({ locale, className }: { locale: Locale; className?: string }) {
  const t = companionStrings(locale);
  // Máy chủ coi như "đang ẩn"; chỉ hiện "Hiện Otto" khi trình duyệt đã đọc lựa chọn thật (ready), tránh nháy lúc tải.
  const { hidden, ready } = useCompanionState();
  return (
    <>
      <button type="button" onClick={() => openFeedback("FEEDBACK")} className={className}>
        <MessageSquareWarning className="size-3.5" aria-hidden="true" />
        {t.feedback}
      </button>
      {hidden && ready && (
        <button type="button" onClick={() => setCompanionHidden(false)} className={className}>
          <Eye className="size-3.5" aria-hidden="true" />
          {t.show}
        </button>
      )}
    </>
  );
}
