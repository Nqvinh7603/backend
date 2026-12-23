"use client";

import { CircleCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";

// Spring Boot đưa người dùng về /login/?verified=1 sau khi bấm liên kết xác nhận email. Link chỉ xác nhận, không mở
// phiên (một link do kẻ khác gửi không được đăng nhập nạn nhân vào tài khoản của kẻ đó): báo một dòng, mời đăng nhập.
export function VerifiedNotice({ message }: { message: string }) {
  if (useSearchParams().get("verified") !== "1") return null;
  return (
    <p role="status" className="flex items-start gap-2.5 rounded-lg bg-success-bg px-3.5 py-3 text-desc text-foreground">
      <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
      {message}
    </p>
  );
}
