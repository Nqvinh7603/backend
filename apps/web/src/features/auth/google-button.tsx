"use client";

import { useSearchParams } from "next/navigation";
import { NEXT_COOKIE, safeNext } from "@/features/access/gate";
import { GoogleMark } from "./google-mark";

// Kiểu chung của nút đăng nhập qua nhà cung cấp (Google, GitHub): viền, nền thẻ, chữ đậm, không gradient.
export const PROVIDER_BUTTON_CLASS = "flex h-12 items-center justify-center gap-3 border border-border-strong bg-card text-ui font-semibold text-foreground transition-colors hover:bg-item-hover";

// Trước khi rời sang nhà cung cấp: có ?next= thì nhớ trang định mở vào cookie ngắn hạn (proxy đưa người dùng về đó sau
// khi đăng nhập).
export function rememberBeforeSignIn(next: string | null) {
  if (next) document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=600; SameSite=Lax`;
}

// Nút sang Google. query: tham số thêm cho /api/auth/login.
export function GoogleButton({ label, query }: { label: string; query?: string }) {
  const next = safeNext(useSearchParams().get("next"));
  return (
    // /api/auth/login là route của Spring Boot chuyển sang Google: phải tải hẳn trang, <Link> sẽ cố điều hướng phía client.
    <a href={query ? `/api/auth/login?${query}` : "/api/auth/login"} onClick={() => rememberBeforeSignIn(next)} className={PROVIDER_BUTTON_CLASS}>
      <GoogleMark className="size-5" />
      {label}
    </a>
  );
}
