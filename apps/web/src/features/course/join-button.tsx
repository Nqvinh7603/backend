"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { courseStrings } from "./strings";

// Tham gia khoá học (26/12/2026, như Udemy): ghi danh vào tài khoản rồi mở chương ở `path`. Khách đăng nhập xong quay lại đúng
// chương đó kèm ?join=1, nút tự ghi danh nên không phải bấm lần hai.
export function JoinButton({ slug, path, locale, variant = "default", className }: { slug: string; path: string; locale: Locale; variant?: "default" | "outline"; className?: string }) {
  const t = courseStrings(locale).join;
  const { user, isLoading } = useCurrentUser();
  const router = useRouter();
  const [isBusy, setBusy] = useState(false);
  const hasAutoJoined = useRef(false);
  const target = localePath(locale, path);

  const join = useCallback(async () => {
    setBusy(true);
    try {
      await api(`/courses/${slug}/join`, { method: "POST" });
      toast.success(t.done);
      if (window.location.pathname === target) {
        window.history.replaceState(null, "", target);
        router.refresh();
      } else router.push(target);
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && error.status === 401) router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(`${target}?join=1`)}`);
      else toast.error(t.failed);
    }
  }, [slug, target, locale, router, t]);

  useEffect(() => {
    if (!user || hasAutoJoined.current || new URLSearchParams(window.location.search).get("join") !== "1") return;
    hasAutoJoined.current = true;
    void Promise.resolve().then(join);
  }, [user, join]);

  function press() {
    // Chưa biết ai đang xem thì cứ gửi: API trả 401 mới đi đăng nhập.
    if (!user && !isLoading) return router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(`${target}?join=1`)}`);
    void join();
  }

  return (
    <Button size="lg" variant={variant} className={className} disabled={isBusy} aria-busy={isBusy} onClick={press}>
      {isBusy && <Loader2 className="animate-spin" aria-hidden="true" />}
      {t.action}
    </Button>
  );
}
