"use client";

import { ArrowRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { withNextHref } from "@/features/auth/post-auth";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Gói Max mở sẵn ở trang thanh toán. Không gắn mã giảm giá ở đây: trang thanh toán tự áp mã đang chạy (AUTO_VOUCHERS).
export const MAX_CHECKOUT_HREF = "/me/pro/?plan=MAX_1M";

const STRINGS = {
  vi: {
    badge: "Pro Max",
    title: "Câu này chỉ có ở Pro Max",
    body: "Câu thực chiến senior: sự cố production, hệ thống phân tán, hiệu năng. Pro Max mở mọi câu như thế này, cùng mọi bài Review PR và lab xử lý sự cố.",
    proLine: "Bạn đang có Pro: phần Pro còn lại tạm dừng khi Max chạy và chạy tiếp khi Max hết.",
    cta: "Mở Pro Max",
    compare: "So sánh các gói",
    signUp: "Tạo tài khoản miễn phí",
    signIn: "Đã có tài khoản? Đăng nhập",
  },
  en: {
    badge: "Pro Max",
    title: "This question is part of Pro Max",
    body: "A hands-on senior question: production incidents, distributed systems, performance. Pro Max opens every question like this, plus every Review PR exercise and incident lab.",
    proLine: "You have Pro: what is left of it pauses while Max runs and resumes when Max ends.",
    cta: "Get Pro Max",
    compare: "Compare plans",
    signUp: "Create a free account",
    signIn: "Have an account? Sign in",
  },
};

export function maxLockStrings(locale: Locale) {
  return STRINGS[locale];
}

// Bảng khoá của câu chỉ có ở Pro Max (access max, 21/12/2026), cùng khung với bảng mời Pro: thay cho đáp án ở trang khoá
// của câu (khách, thành viên, Pro thường) và trong thẻ Ôn lại / Phỏng vấn thử (compact: bỏ dòng phụ). Không lượt thử nào
// mở được câu Max. Thành viên đã đăng nhập: nút chính mở trang thanh toán với gói Max 1 tháng; khách: tạo tài khoản trước.
export function MaxLockPanel({ locale, compact = false, className }: { locale: Locale; compact?: boolean; className?: string }) {
  const text = STRINGS[locale];
  const { user } = useCurrentUser();
  const pathname = usePathname();
  const isGuest = !user;
  return (
    <section aria-labelledby="max-lock-title" className={cn("border border-border bg-card", className)}>
      <div className="p-5 sm:p-6">
        <p className="flex items-center gap-2 text-label text-primary">
          <LockKeyhole className="size-4" aria-hidden="true" />
          {text.badge}
        </p>
        <h2 id="max-lock-title" className="mt-2 text-subhead text-foreground">
          {text.title}
        </h2>
        <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{text.body}</p>
        {!compact && isProUser(user) && <p className="mt-2 max-w-prose text-ui text-foreground">{text.proLine}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {isGuest ? (
            <>
              <Button asChild>
                <Link href={withNextHref(localePath(locale, "/signup/"), pathname)} prefetch={false}>
                  {text.signUp}
                  <ArrowRight />
                </Link>
              </Button>
              <Link href={`${localePath(locale, "/pro/")}#pro-max`} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {text.compare}
              </Link>
              <Link href={withNextHref(localePath(locale, "/login/"), pathname)} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {text.signIn}
              </Link>
            </>
          ) : (
            <>
              <Button asChild>
                <Link href={localePath(locale, MAX_CHECKOUT_HREF)} prefetch={false}>
                  {text.cta}
                  <ArrowRight />
                </Link>
              </Button>
              <Link href={`${localePath(locale, "/pro/")}#pro-max`} prefetch={false} className="text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {text.compare}
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
