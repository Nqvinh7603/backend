"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { CHECKOUT_PATH } from "./lock-panel";
import { proStrings } from "./strings";

// Mục "Gói Pro" ở /me: đang ở gói nào, Pro còn hạn tới đâu, nút sang trang thanh toán / xin mở Pro.
export function ProAccount({ locale }: { locale: Locale }) {
  const text = proStrings(locale).account;
  const { user, isLoading } = useCurrentUser();
  if (isLoading || !user) return null;
  const until = user.proExpiresAt ? new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(user.proExpiresAt)) : null;
  const message = user.bypass ? text.bypass : isProUser(user) ? text.pro(until) : text.member;
  return (
    <section className="px-4 pb-6 sm:px-8">
      <div className="mx-auto flex max-w-[44rem] flex-wrap items-center justify-between gap-4 border border-border bg-card p-5">
        <div className="min-w-0">
          <h2 className="text-item text-foreground">{text.title}</h2>
          <p className="mt-1 text-ui text-muted-foreground">{message}</p>
        </div>
        {!user.bypass && (
          <Button asChild variant={isProUser(user) ? "outline" : "default"}>
            <Link href={localePath(locale, CHECKOUT_PATH)}>{isProUser(user) ? text.extend : text.upgrade}</Link>
          </Button>
        )}
      </div>
    </section>
  );
}
