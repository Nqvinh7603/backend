"use client";

import { useSearchParams } from "next/navigation";
import { NEXT_COOKIE, safeNext } from "@/features/access/gate";
import { consentCookie } from "@/features/account/marketing";
import { GoogleMark } from "./google-mark";

// Nút sang Google. Có ?next= thì nhớ trang định mở vào cookie ngắn hạn; proxy đưa người dùng về đó sau khi đăng nhập.
// query: tham số thêm cho /api/auth/login, vd. notify=1&locale=vi khi người dùng tích ô nhận email bài mới.
// consent (chỉ màn đăng ký / nhận lời mời): ô "Nhận voucher…" đang tích hay không, mang qua vòng Google bằng cookie sr_mc.
export function GoogleButton({ label, query, consent }: { label: string; query?: string; consent?: boolean }) {
  const next = safeNext(useSearchParams().get("next"));
  return (
    // /api/auth/login là route của Spring Boot chuyển sang Google: phải tải hẳn trang, <Link> sẽ cố điều hướng phía client.
    <a
      href={query ? `/api/auth/login?${query}` : "/api/auth/login"}
      onClick={() => {
        if (next) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=600; SameSite=Lax`;
        if (consent !== undefined) document.cookie = consentCookie(consent, location.protocol === "https:");
      }}
      className="flex h-12 items-center justify-center gap-3 border border-border-strong bg-card text-ui font-semibold text-foreground transition-colors hover:bg-item-hover"
    >
      <GoogleMark className="size-5" />
      {label}
    </a>
  );
}
