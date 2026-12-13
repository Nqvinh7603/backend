"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { tryGradingHref } from "./hero";
import { todayStrings } from "./strings";

// Hàng nút ở hero (khách lẫn thành viên): một nút hổ phách "Thử chấm một câu" và một link chữ tới bài kiểm tra trình độ.
// Lúc chưa biết là ai (server, đang hỏi /api/me) vẽ bản khách; đổi sang thành viên chỉ đổi href, không đổi bố cục.
export function HomeHeroActions({ locale }: { locale: Locale }) {
  const { user } = useCurrentUser();
  const text = todayStrings(locale);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
      <Button asChild size="lg" variant="cta" className="h-11 px-5">
        <Link href={tryGradingHref(locale, Boolean(user))}>{text.tryGrading}</Link>
      </Button>
      <Link href={localePath(locale, "/level-test/")} className="inline-flex min-h-11 items-center text-ui font-semibold text-foreground underline-offset-4 hover:underline">
        {text.levelTest}
      </Link>
    </div>
  );
}

// Phần chỉ thành viên thấy (bảng ba việc, thử thách hôm nay, lời mời nhận tin): khách không vẽ gì.
export function HomeStart({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  return user ? children : null;
}
