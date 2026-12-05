"use client";

import type { ReactNode } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { ProLockPanel } from "@/features/pro/lock-panel";
import type { Locale } from "@/lib/i18n";

// Bản xem trước còn là trang khoá của thành viên chưa Pro (bài pro_only, bài dự án pro hết lượt thử): proxy trả cùng một
// trang tĩnh cho cả hai. HTML luôn là bản của khách (khối mời đăng ký: không cloaking); trình duyệt của thành viên đổi khối
// đó thành bảng mời Pro sau khi biết người đang xem.
export function GuestCtaOrProLock({ locale, variant, proOnly, children }: { locale: Locale; variant: "runner" | "sql" | "lab"; proOnly: boolean; children: ReactNode }) {
  const { user } = useCurrentUser();
  if (user) return <ProLockPanel locale={locale} variant={variant} proOnly={proOnly} />;
  return children;
}
