"use client";

import { LogOut, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { IMPERSONATION_BLOCKED_EVENT, IMPERSONATION_FLAG, impersonationBlockedMessage, minutesLeft, msUntilNextTick } from "@/features/access/impersonation";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";

// Dải báo "đang đăng nhập hộ" (features/access/impersonation.ts): đỏ đậm, chữ trắng, luôn trên cùng mọi trang khi phiên đang
// đăng nhập hộ, không có nút đóng. Cùng chỗ với dải "Xem với vai trò" (view-as.tsx). Menu quản trị tự ẩn vì /api/me lúc này là
// thành viên (không quyền quản trị).
const STRINGS = {
  vi: {
    using: (name: string, email: string) => `Đang dùng tài khoản ${name} (${email})`,
    left: (minutes: number) => `còn ${String(minutes).padStart(2, "0")} phút`,
    exit: "Thoát",
    exiting: "Đang thoát…",
    expired: "Phiên đăng nhập hộ đã hết 30 phút. Bạn đã về lại tài khoản của mình.",
    exitFailed: "Chưa thoát được, thử lại.",
  },
  en: {
    using: (name: string, email: string) => `Using the account of ${name} (${email})`,
    left: (minutes: number) => `${String(minutes).padStart(2, "0")} min left`,
    exit: "Exit",
    exiting: "Exiting…",
    expired: "The 30-minute sign-in as another user has ended. You are back on your own account.",
    exitFailed: "Could not exit, try again.",
  },
} satisfies Record<Locale, unknown>;

function readFlag() {
  try {
    return sessionStorage.getItem(IMPERSONATION_FLAG);
  } catch {
    return null;
  }
}

function writeFlag(value: string | null) {
  try {
    if (value) sessionStorage.setItem(IMPERSONATION_FLAG, value);
    else sessionStorage.removeItem(IMPERSONATION_FLAG);
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất thông báo "đã hết giờ".
  }
}

function adminPeopleUrl(locale: Locale, userId: number) {
  return `${locale === "en" ? "/en" : ""}/admin/people/?user=${userId}`;
}

export function ImpersonationBar({ locale }: { locale: Locale }) {
  const { realUser, isLoading } = useCurrentUser();
  const t = STRINGS[locale];
  const impersonation = realUser?.impersonation ?? null;
  // Số phút còn lại; null cho tới lần đếm đầu (không đọc đồng hồ lúc render, để trang dựng sẵn được).
  const [minutes, setMinutes] = useState<number | null>(null);
  const [isExiting, setExiting] = useState(false);

  // Vừa đăng nhập hộ ở lần tải trước, giờ /api/me không còn: API đã tự trả về chủ site (hết 30 phút) → báo một lần.
  useEffect(() => {
    if (isLoading) return;
    if (impersonation) writeFlag(String(impersonation.targetId));
    else if (readFlag()) {
      writeFlag(null);
      toast.info(t.expired);
    }
  }, [isLoading, impersonation, t.expired]);

  // Đếm ngược theo phút (chỉ vẽ lại khi số phút đổi); về 0 thì tải lại: request đó làm API trả phiên về chủ site.
  useEffect(() => {
    if (!impersonation) return;
    let timer = 0;
    const tick = () => {
      const now = Date.now();
      setMinutes(minutesLeft(impersonation.expiresAt, now));
      const wait = msUntilNextTick(impersonation.expiresAt, now);
      if (wait === 0) location.reload();
      else timer = window.setTimeout(tick, wait);
    };
    timer = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timer);
  }, [impersonation]);

  useEffect(() => {
    if (!impersonation) return;
    const onBlocked = () => toast.error(impersonationBlockedMessage(locale), { id: "impersonation-blocked" });
    window.addEventListener(IMPERSONATION_BLOCKED_EVENT, onBlocked);
    return () => window.removeEventListener(IMPERSONATION_BLOCKED_EVENT, onBlocked);
  }, [impersonation, locale]);

  if (!realUser || !impersonation) return null;

  async function exit() {
    if (!impersonation) return;
    setExiting(true);
    try {
      await api<void>("/impersonation/stop", { method: "POST" });
      writeFlag(null);
      location.assign(adminPeopleUrl(locale, impersonation.targetId));
    } catch {
      setExiting(false);
      toast.error(t.exitFailed);
    }
  }

  const name = realUser.name || realUser.email;
  return (
    <div role="status" aria-live="polite" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b-2 border-red-950 bg-red-700 px-4 py-2.5 text-ui text-white sm:px-6 dark:bg-red-800">
      <UserRound className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold break-words">{t.using(name, realUser.email)}</span>
        {minutes !== null && <span className="ml-3 tabular-nums">{t.left(minutes)}</span>}
      </p>
      <Button size="sm" variant="outline" className="border-white bg-white text-red-800 hover:bg-red-50 hover:text-red-900 dark:border-white dark:bg-white dark:text-red-800" disabled={isExiting} onClick={exit}>
        <LogOut aria-hidden />
        {isExiting ? t.exiting : t.exit}
      </Button>
    </div>
  );
}
