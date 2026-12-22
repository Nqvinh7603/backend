"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ByAudience } from "@/features/auth/audience";
import { useCurrentUser } from "@/features/auth/current-user";
import { quickTestPath } from "@/features/level-test/quick";
import { localePath, type Locale } from "@/lib/i18n";
import { tryGradingHref } from "./hero";
import { todayStrings } from "./strings";

// Hàng nút ở hero. Khách: nút chính vào bài thử 8 câu, làm được ngay (22/12/2026: trước đó "Thử chấm một câu" dẫn khách vào form
// đăng nhập); AI chấm là link phụ, ghi rõ cần tài khoản. Thành viên: như cũ. hasQuick = false (kho câu free không đủ 8 câu):
// khách tới trang Kiểm tra trình độ.
export function HomeHeroActions({ locale, hasQuick }: { locale: Locale; hasQuick: boolean }) {
  const text = todayStrings(locale);
  const link = "inline-flex min-h-11 items-center text-ui font-semibold text-foreground underline-offset-4 hover:underline";
  return (
    <div className="mt-6">
      <ByAudience
        guest={
          <>
            <Button asChild size="lg" variant="cta" className="h-11 px-5">
              <Link href={hasQuick ? quickTestPath(locale) : localePath(locale, "/level-test/")}>{hasQuick ? text.quickTest : text.levelTest}</Link>
            </Button>
            {hasQuick && <p className="mt-2 text-desc text-muted-foreground">{text.quickTestNote}</p>}
            <Link href={tryGradingHref(locale, false)} prefetch={false} className={`${link} mt-1`}>
              {text.tryGradingGuest}
            </Link>
          </>
        }
        member={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg" variant="cta" className="h-11 px-5">
              <Link href={tryGradingHref(locale, true)}>{text.tryGrading}</Link>
            </Button>
            <Link href={localePath(locale, "/level-test/")} className={link}>
              {text.levelTest}
            </Link>
          </div>
        }
      />
    </div>
  );
}

// Phần chỉ thành viên thấy (bảng ba việc, thử thách hôm nay, lời mời nhận tin): khách không vẽ gì.
// Lúc đang hỏi /api/me: giữ chỗ bằng `reserve` (thẻ thử thách đang tải + bảng ba việc), chỉ hiện cho người lần trước là
// thành viên (html[data-banner-audience] khác GUEST, đặt trước khi vẽ: features/banner). Khi /api/me về, phần thật thay
// đúng chỗ đó thay vì chen vào và đẩy hàng chủ đề xuống (CLS ~0.05 trên màn rộng). Khách không thấy, không bị co lại.
export function HomeStart({ reserve, children }: { reserve?: ReactNode; children: ReactNode }) {
  const { user, isLoading } = useCurrentUser();
  if (user) return children;
  if (isLoading && reserve) {
    return (
      <div className="member-reserve" aria-hidden="true" inert>
        {reserve}
      </div>
    );
  }
  return null;
}
