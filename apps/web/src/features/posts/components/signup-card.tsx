"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ByAudience } from "@/features/auth/audience";
import { withNextHref } from "@/features/auth/post-auth";
import { quickTestPath } from "@/features/level-test/quick";
import { localePath, type Locale } from "@/lib/i18n";
import { signupCardStrings } from "./signup-card-strings";

// Cuối bài miễn phí, chỉ khách thấy (22/12/2026): tài khoản cho thêm gì ngoài bài vừa đọc, gắn với chủ đề của bài khi bộ câu hỏi
// có câu lấy bài này làm nguồn. Một nút, đăng ký xong quay về đúng bài này; dưới nút là bài thử 8 câu cho người chưa muốn đăng ký.
// Bản của khách nằm sẵn trong HTML nên không đẩy trang. Bài Pro đã có bảng mời riêng (post-paywall.tsx), không dùng thẻ này.
export function PostSignupCard({ locale, topic, questions, hasQuick, className }: { locale: Locale; topic?: string; questions: number; hasQuick: boolean; className?: string }) {
  const text = signupCardStrings(locale);
  const pathname = usePathname();
  return (
    <ByAudience
      className={className}
      guest={
        <section aria-labelledby="post-signup" className="border border-border bg-card p-5 sm:p-6">
          <h2 id="post-signup" className="text-subhead text-balance text-foreground">
            {topic ? text.topicTitle(topic) : text.title}
          </h2>
          <p className="mt-1.5 max-w-prose text-ui text-pretty text-muted-foreground">{topic ? text.topicBody(questions) : text.body}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Button asChild>
              <Link href={withNextHref(localePath(locale, "/signup/"), pathname)} prefetch={false}>
                {text.cta}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            {hasQuick && (
              <Link href={quickTestPath(locale)} prefetch={false} className="inline-flex min-h-6 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {text.quick}
              </Link>
            )}
          </div>
        </section>
      }
    />
  );
}
