"use client";

import { Check, Minus } from "lucide-react";
import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { readLocked, rememberLocked, unlockLines, type LockedItem, type UnlockCounts } from "./checkout-unlocks";
import type { PlanTier } from "./types";

// Đặt ở trang khoá của câu hỏi và chỗ cắt của bài viết: nhớ món người xem vừa muốn mở để trang thanh toán nhắc lại đúng món đó.
export function RememberLocked({ title, topic, max }: LockedItem) {
  useEffect(() => rememberLocked({ title, ...(topic ? { topic } : {}), ...(max ? { max } : {}) }), [title, topic, max]);
  return null;
}

// Nằm trên mã QR, chỉ vẽ sau khi trang đã có trạng thái (client), nên đọc sessionStorage ngay lần vẽ đầu mà không lệch bản dựng sẵn.
export function UnlockNote({ locale, tier, counts }: { locale: Locale; tier: PlanTier; counts: UnlockCounts }) {
  const [locked] = useState(() => readLocked());
  const { label, lines } = unlockLines(locale, tier, counts, locked);
  if (!lines.length) return null;
  return (
    <ul aria-label={label} data-unlock-note="" className="mt-3 grid gap-1.5 rounded-xl border border-border bg-muted px-4 py-3">
      {lines.map(({ text, isMissing }) => (
        <li key={text} className="flex min-w-0 items-start gap-2 text-ui text-foreground tabular-nums">
          {isMissing ? <Minus className="mt-1 size-3.5 shrink-0 text-muted-foreground" strokeWidth={2.5} aria-hidden="true" /> : <Check className="mt-1 size-3.5 shrink-0 text-success" strokeWidth={2.5} aria-hidden="true" />}
          <span className="min-w-0 wrap-anywhere">{text}</span>
        </li>
      ))}
    </ul>
  );
}
