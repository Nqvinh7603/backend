"use client";

import { useState } from "react";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { isMailOn, type MarketingResult } from "./marketing";
import { accountStrings } from "./strings";

type Status = "idle" | "saving" | "off" | "failed";

// Email nhắc ôn và ưu đãi của chính người đang xem. Đăng nhập hộ hay "xem với vai trò" thì coi như không có (không tắt hộ ai).
export function useMailNotice() {
  const { user, viewAs } = useCurrentUser();
  const [status, setStatus] = useState<Status>("idle");
  const canControl = Boolean(user && !viewAs && !user.impersonation && isMailOn(user));

  async function turnOff() {
    setStatus("saving");
    try {
      await api<MarketingResult>("/me/marketing", { method: "PUT", body: { consent: false, source: "settings" } });
      setStatus("off");
    } catch {
      setStatus("failed");
    }
  }

  return { canControl, status, isOn: canControl && status !== "off", turnOff };
}

// Một dòng báo trước kèm nút tắt ngay tại chỗ (bước làm quen, cuối buổi học đầu). Ai đã tắt từ trước thì không thấy gì.
export function MailNotice({ locale, notice, className }: { locale: Locale; notice: ReturnType<typeof useMailNotice>; className?: string }) {
  const text = accountStrings(locale).notice;
  if (!notice.canControl) return null;
  return (
    <p role="status" className={cn("text-ui text-muted-foreground", className)}>
      {notice.status === "off" ? (
        text.off
      ) : (
        <>
          {text.on}{" "}
          <button type="button" disabled={notice.status === "saving"} onClick={() => void notice.turnOff()} className="cursor-pointer font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:underline disabled:cursor-default disabled:opacity-60">
            {text.turnOff}
          </button>
          {notice.status === "failed" && <span className="text-destructive"> {text.failed}</span>}
        </>
      )}
    </p>
  );
}

// Màn đăng ký và nhận lời mời: chưa có tài khoản nên chưa có gì để tắt, chỉ nói trước và chỉ chỗ tắt.
export function SignupMailLine({ locale }: { locale: Locale }) {
  return <p className="text-sm leading-5 text-muted-foreground">{accountStrings(locale).notice.signup}</p>;
}
