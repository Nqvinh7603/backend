"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { coursePath } from "./gate";
import { courseStrings } from "./strings";

// Khoá học ở trang giá, dưới khối Sổ tay. launched: đã mở cho Mọi người (server hỏi không kèm phiên) thì có sẵn trong HTML; chưa
// ra mắt thì chỉ người có cờ course thấy.
export function CourseBlock({ locale, launched, priceVnd }: { locale: Locale; launched: boolean; priceVnd: number | null }) {
  const { user } = useCurrentUser();
  if (!launched && !user?.features?.course) return null;
  const t = courseStrings(locale).proBlock;
  return (
    <section aria-labelledby="pro-course" className="rounded-3xl border border-primary/15 bg-primary-light">
      <div className="flex flex-col gap-5 p-5 sm:p-8 md:flex-row md:items-center md:justify-between md:gap-10">
        <div className="min-w-0">
          <h2 id="pro-course" className="text-heading text-foreground">
            {t.title}
          </h2>
          <p className="mt-1 max-w-prose text-lead text-pretty text-foreground">{t.body}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild size="lg">
            <Link href={localePath(locale, coursePath("ewallet"))} prefetch={false}>
              {t.open}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
          {priceVnd !== null && (
            <p className="text-ui text-muted-foreground tabular-nums">
              {t.price} <span className="font-semibold text-foreground">{formatVnd(priceVnd)}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
