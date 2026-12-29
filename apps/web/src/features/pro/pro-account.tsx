"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { CHECKOUT_PATH } from "./lock-panel";
import { proStrings } from "./strings";

// Mục "Gói Pro" ở /me: đang ở gói nào, Pro còn hạn tới đâu, nút sang trang thanh toán / xin mở Pro.
export function ProAccount({ locale }: { locale: Locale }) {
  const text = proStrings(locale).account;
  const { user, isLoading } = useCurrentUser();
  if (isLoading || !user) return null;
  const until = user.proExpiresAt ? formatProLastDay(locale, user.proExpiresAt) : null;
  const message = user.bypass ? text.bypass : isProUser(user) ? text.pro(until) : text.member;
  return (
    <section className="px-4 pb-6 sm:px-8">
      <div className="mx-auto flex max-w-[44rem] flex-wrap items-center justify-between gap-4 border border-border bg-card p-5">
        <div className="min-w-0">
          <h2 className="text-item text-foreground">{text.title}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{message}</p>
        </div>
        {/* Pro không giới hạn thời gian thì không có gì để gia hạn. */}
        {!user.bypass && !(isProUser(user) && !user.proExpiresAt) && (
          <Button asChild variant="outline">
            <Link href={localePath(locale, CHECKOUT_PATH)}>{isProUser(user) ? text.extend : text.upgrade}</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
