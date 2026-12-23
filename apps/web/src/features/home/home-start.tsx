"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ByAudience } from "@/features/auth/audience";
import { JD_PATH, jdPitch } from "@/features/jd/pitch";
import { quickTestPath } from "@/features/level-test/quick";
import { localePath, type Locale } from "@/lib/i18n";
import { tryGradingHref } from "./hero";
import { todayStrings } from "./strings";

// Hàng nút ở hero. Khách: nút chính vào bài thử 8 câu, link phụ là Dán JD (23/12/2026), cả hai làm được ngay không cần tài khoản;
// AI chấm có mục riêng bên dưới. Thành viên: như cũ. hasQuick = false (kho câu free không đủ 8 câu): khách tới trang Kiểm tra trình độ.
export function HomeHeroActions({ locale, hasQuick }: { locale: Locale; hasQuick: boolean }) {
  const text = todayStrings(locale);
  const link = "inline-flex min-h-11 items-center text-ui font-semibold text-foreground underline-offset-4 hover:underline";
  return (
    <div className="mt-6">
      <ByAudience
        guest={
          <>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" variant="cta" className="h-12 px-5">
                <Link href={hasQuick ? quickTestPath(locale) : localePath(locale, "/level-test/")}>{hasQuick ? text.quickTest : text.levelTest}</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 px-5">
                <Link href={localePath(locale, JD_PATH)} prefetch={false}>
                  {jdPitch(locale).heroButton}
                </Link>
              </Button>
            </div>
            {hasQuick && <p className="quick-note mt-3 text-desc text-muted-foreground">{text.quickTestNote}</p>}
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
