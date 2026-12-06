"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { todayStrings } from "./strings";

// Hai nút ở hero cho khách: "Tạo tài khoản miễn phí" + "Thử một câu" (mở câu của thẻ chốt mẫu). Thành viên không cần.
// Lúc chưa biết là ai (server, đang hỏi /api/me) vẽ bản khách: đa số người mở trang chủ là khách và máy tìm kiếm cũng thấy bản này.
export function HomeHeroActions({ locale, tryHref }: { locale: Locale; tryHref: string }) {
  const { user } = useCurrentUser();
  if (user) return null;
  const text = todayStrings(locale).guest;
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <Button asChild size="lg" className="h-12 px-6 text-lead font-semibold">
        <Link href={localePath(locale, "/signup/")}>{text.signUp}</Link>
      </Button>
      <Button asChild size="lg" variant="outline" className="h-12 px-6 text-lead font-semibold">
        <Link href={tryHref}>{text.tryIt}</Link>
      </Button>
    </div>
  );
}

// Phần chỉ thành viên thấy (bảng ba việc, thử thách hôm nay, lời mời nhận tin): khách không vẽ gì.
export function HomeStart({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  return user ? children : null;
}
