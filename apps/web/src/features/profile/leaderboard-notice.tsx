"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { profileStrings } from "./strings";
import type { MyLeaderboard } from "./types";

// Thanh báo một lần cho thành viên đang có mặt trên Bảng xếp hạng: "Tên và ảnh của bạn đang hiện trên Bảng xếp hạng."
// "Ẩn tôi" ẩn khỏi mọi bảng ngay, "Đã hiểu" tắt vĩnh viễn; cả hai lưu phía máy chủ (app_user.leaderboard_notice_dismissed_at).
// Cờ localStorage chỉ để khỏi hỏi lại /me/leaderboard ở mỗi trang sau khi đã xong; mất cờ thì máy chủ vẫn quyết định.
const DONE_KEY = "sr.lb-notice";

function isDone() {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return false;
  }
}

function markDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ phải hỏi lại máy chủ ở trang sau.
  }
}

export function LeaderboardNotice({ locale }: { locale: Locale }) {
  const t = profileStrings(locale).notice;
  const { user } = useCurrentUser();
  const userId = user?.id;
  const [isShown, setShown] = useState(false);
  const [isBusy, setBusy] = useState(false);

  useEffect(() => {
    if (userId === undefined || isDone()) return;
    let isCancelled = false;
    api<MyLeaderboard>("/me/leaderboard").then(
      (me) => {
        if (isCancelled) return;
        if (me.noticeDismissed || me.hidden || me.listed === false) markDone();
        else setShown(true);
      },
      () => undefined,
    );
    return () => {
      isCancelled = true;
    };
  }, [userId]);

  async function act(action: "dismiss" | "hide") {
    setBusy(true);
    try {
      await api(`/me/leaderboard/notice/${action}`, { method: "POST" });
      markDone();
      setShown(false);
    } catch {
      toast.error(t.failed);
    } finally {
      setBusy(false);
    }
  }

  if (!isShown) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-primary-light px-4 py-2 text-ui text-foreground sm:px-6">
      <span className="min-w-0 flex-1">{t.text}</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={isBusy} onClick={() => act("hide")}>
          {t.hide}
        </Button>
        <Button size="sm" disabled={isBusy} onClick={() => act("dismiss")}>
          {t.ok}
        </Button>
        <Button size="icon" variant="ghost" className="size-8" disabled={isBusy} aria-label={t.ok} onClick={() => act("dismiss")}>
          <X />
        </Button>
      </div>
    </div>
  );
}
