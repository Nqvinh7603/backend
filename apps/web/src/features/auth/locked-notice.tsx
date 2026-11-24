"use client";

import { LockKeyhole } from "lucide-react";
import { useSearchParams } from "next/navigation";

// Khi bị đưa tới đây từ một trang cần đăng nhập: nói rõ vì sao, không để người dùng tưởng bấm nhầm.
export function LockedNotice({ text }: { text: string }) {
  if (!useSearchParams().get("next")) return null;
  return (
    <p className="flex items-start gap-2.5 bg-primary-light px-3.5 py-3 text-[14px] leading-6 text-primary">
      <LockKeyhole className="mt-0.5 size-4 shrink-0" />
      {text}
    </p>
  );
}
