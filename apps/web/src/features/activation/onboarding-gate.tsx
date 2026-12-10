"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { AUTH_PREFIXES } from "@/features/access/gate";
import { useCurrentUser } from "@/features/auth/current-user";
import { onboardingPath } from "@/features/auth/post-auth";
import type { Locale } from "@/lib/i18n";
import { reportFunnel } from "./funnel";
import { starterMailDay } from "./today-plan-model";
import { isRememberedOnboarded, loadWelcome } from "./use-welcome";

function isExempt(pathname: string) {
  const path = pathname.startsWith("/en/") || pathname === "/en" ? pathname.slice(3) || "/" : pathname;
  return path === "/welcome" || path.startsWith("/welcome/") || AUTH_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

// Lớp cuối của bước làm quen bắt buộc (09/12/2026), ở mọi trang: thành viên mới chưa qua bước làm quen (API required) mở bất kỳ
// trang nào (kể cả trang công khai mà proxy không hỏi phiên: bài viết, Hôm nay) thì sang /welcome/?next=<trang này>. Chủ site
// đăng nhập hộ thì không. Thành viên đã qua: nhớ ở máy, không hỏi API nữa.
// Kèm: mở link email Ngày 1 / Ngày 3 (?ref=email-day1|email-day3) thì báo starter_mail_clicked.
export function OnboardingGate({ locale }: { locale: Locale }) {
  const { user, realUser } = useCurrentUser();
  const pathname = usePathname();
  const userId = user && !user.impersonation && user.id === realUser?.id ? user.id : undefined;

  useEffect(() => {
    if (userId === undefined || !pathname || isExempt(pathname) || isRememberedOnboarded(userId)) return;
    let isCancelled = false;
    void loadWelcome(userId).then((state) => {
      if (isCancelled || !state?.required) return;
      const { pathname: current, search, hash } = window.location;
      window.location.replace(onboardingPath(locale === "en", `${current}${search}${hash}`));
    });
    return () => {
      isCancelled = true;
    };
  }, [userId, pathname, locale]);

  useEffect(() => {
    if (userId === undefined) return;
    const day = starterMailDay(new URLSearchParams(window.location.search).get("ref"));
    if (day) reportFunnel("starter_mail_clicked", day);
  }, [userId, pathname]);

  return null;
}
