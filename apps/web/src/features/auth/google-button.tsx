"use client";

import { useSearchParams } from "next/navigation";
import { NEXT_COOKIE, safeNext } from "@/features/access/gate";
import { GoogleMark } from "./google-mark";

// Nút sang Google. Có ?next= thì nhớ trang định mở vào cookie ngắn hạn; proxy đưa người dùng về đó sau khi đăng nhập.
// query: tham số thêm cho /api/auth/login, vd. notify=1&locale=vi khi người dùng tích ô nhận email bài mới.
export function GoogleButton({ label, query }: { label: string; query?: string }) {
  const next = safeNext(useSearchParams().get("next"));
  return (
    // /api/auth/login là route của Spring Boot chuyển sang Google: phải tải hẳn trang, <Link> sẽ cố điều hướng phía client.
    <a
      href={query ? `/api/auth/login?${query}` : "/api/auth/login"}
      onClick={() => {
        if (next) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=600; SameSite=Lax`;
      }}
      className="flex h-12 items-center justify-center gap-3 border border-border-strong bg-card text-[15px] font-semibold text-foreground transition-colors hover:bg-item-hover"
    >
      <GoogleMark className="size-5" />
      {label}
    </a>
  );
}
