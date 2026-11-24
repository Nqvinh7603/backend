"use client";

import { CircleCheck, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

// Spring Boot đưa người dùng về /?login=verified sau khi bấm liên kết xác nhận email (đã mở phiên).
// Báo một dòng ở đầu trang chủ; đóng thì bỏ tham số khỏi URL để tải lại không hiện nữa.
export function VerifiedNotice({ message, dismissLabel }: { message: string; dismissLabel: string }) {
  const isVerified = useSearchParams().get("login") === "verified";
  const [isDismissed, setDismissed] = useState(false);
  if (!isVerified || isDismissed) return null;
  const dismiss = () => {
    setDismissed(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("login");
    window.history.replaceState(window.history.state, "", url);
  };
  return (
    <div role="status" className="mb-8 flex items-center gap-3 border border-success/30 bg-success-bg px-4 py-3 text-[15px] text-foreground">
      <CircleCheck className="size-[18px] shrink-0 text-success" aria-hidden="true" />
      <p className="min-w-0 flex-1">{message}</p>
      <button type="button" onClick={dismiss} aria-label={dismissLabel} className="-mr-2 flex size-9 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </button>
    </div>
  );
}
