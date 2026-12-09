"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { safeNext } from "@/features/access/gate";
import { GithubMark } from "./github-mark";
import { PROVIDER_BUTTON_CLASS, rememberBeforeSignIn } from "./google-button";
import { authProviders } from "./providers";

// /api/auth/login?provider=github: cùng đường với Google (lời mời, ô nhận email, quay lại trang định mở), chỉ khác nhà cung cấp.
export function githubLoginHref(query?: string) {
  return `/api/auth/login?provider=github${query ? `&${query}` : ""}`;
}

// Phần hiển thị, không hỏi API: enabled=false (API chưa cấu hình GitHub) thì không vẽ gì.
export function GithubLink({ enabled, label, href, onClick }: { enabled: boolean; label: string; href: string; onClick?: () => void }) {
  if (!enabled) return null;
  return (
    <a href={href} onClick={onClick} className={PROVIDER_BUTTON_CLASS}>
      <GithubMark className="size-5" />
      {label}
    </a>
  );
}

// Nút "Tiếp tục với GitHub" cạnh nút Google. Chỉ hiện khi API báo GitHub đang bật.
export function GithubButton({ label, query, consent }: { label: string; query?: string; consent?: boolean }) {
  const next = safeNext(useSearchParams().get("next"));
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let alive = true;
    authProviders().then((providers) => alive && setEnabled(providers.github));
    return () => {
      alive = false;
    };
  }, []);
  return <GithubLink enabled={enabled} label={label} href={githubLoginHref(query)} onClick={() => rememberBeforeSignIn(next, consent)} />;
}
