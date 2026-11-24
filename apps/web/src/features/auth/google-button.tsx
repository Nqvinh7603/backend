"use client";

import { useSearchParams } from "next/navigation";
import { NEXT_COOKIE, safeNext } from "@/features/access/gate";
import { GoogleMark } from "./google-mark";

// Nút sang Google. Có ?next= thì nhớ trang định mở vào cookie ngắn hạn; proxy đưa người dùng về đó sau khi đăng nhập.
export function GoogleButton({ label }: { label: string }) {
  const next = safeNext(useSearchParams().get("next"));
  return (
    <a
      href="/api/auth/login"
      onClick={() => {
        if (next) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=600; SameSite=Lax`;
      }}
      className="flex h-12 items-center justify-center gap-3 rounded-xl border border-border-strong bg-card text-[15px] font-semibold text-foreground transition-colors hover:bg-item-hover"
    >
      <GoogleMark className="size-5" />
      {label}
    </a>
  );
}
