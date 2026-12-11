"use client";

import { ArrowLeft, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { withNextHref } from "@/features/auth/post-auth";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { accessLink, accessNote, guestTrialNote, lockedTitle, signInLabel, type FeatureAccess } from "./entitlements";

// Một dòng cạnh nút bắt đầu / nộp bài của mục Pro Max (Review PR, lab sự cố): "còn N lượt thử", "đã hết lượt" (+ link
// Lên Pro / Mở Pro Max), Max đã hết (chỉ xem lại), hay với khách "Đăng nhập để thử miễn phí 1 bài". Không có gì để nói
// (Max, nhân sự, mục đã mở bằng lượt thử): không vẽ gì.
export function FeatureAccessNote({ locale, access, isGuest = false, maxLaunched = false, className }: { locale: Locale; access: FeatureAccess | null; isGuest?: boolean; maxLaunched?: boolean; className?: string }) {
  const pathname = usePathname();
  if (isGuest) {
    return (
      <p className={cn("text-meta text-muted-foreground", className)}>
        {guestTrialNote(locale)}.{" "}
        <Link href={withNextHref(localePath(locale, "/login/"), pathname)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
          {signInLabel(locale)}
        </Link>
      </p>
    );
  }
  const text = accessNote(locale, access, maxLaunched);
  if (!text) return null;
  const link = accessLink(locale, access, maxLaunched);
  const isLocked = Boolean(access && !access.allowed);
  return (
    <p className={cn("text-meta", isLocked ? "text-foreground" : "text-muted-foreground", className)}>
      {isLocked && <LockKeyhole className="mr-1.5 inline size-3.5 -translate-y-px text-primary" aria-hidden="true" />}
      {text}
      {link && (
        <>
          {" "}
          <Link href={localePath(locale, link.href)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
            {link.label}
          </Link>
        </>
      )}
    </p>
  );
}

// Mục đã khoá (hết lượt thử, chưa từng bắt đầu): API trả 403 max_required thay cho nội dung, trang chỉ còn khung này.
// access null (chưa hỏi xong / lỗi): vẫn khoá, câu chung "dành cho Pro Max" không có, nên dùng câu hết lượt của Free.
export function FeatureLockCard({ locale, access, maxLaunched, backHref, backLabel }: { locale: Locale; access: FeatureAccess | null; maxLaunched: boolean; backHref: string; backLabel: string }) {
  const locked: FeatureAccess = access && !access.allowed ? access : { allowed: false, readOnly: false, reason: "LOCKED", trialsUsed: 1, trialsLimit: 1, trialsLeft: 0 };
  const link = accessLink(locale, locked, maxLaunched);
  return (
    <section aria-labelledby="feature-lock-title" className="max-w-xl border border-border bg-card p-5 sm:p-6">
      <p className="flex items-center gap-2 text-label text-primary">
        <LockKeyhole className="size-4" aria-hidden="true" />
        Pro
      </p>
      <h1 id="feature-lock-title" className="mt-2 text-subhead text-foreground">
        {lockedTitle(locale)}
      </h1>
      <p className="mt-1.5 max-w-prose text-ui text-muted-foreground">{accessNote(locale, locked, maxLaunched)}</p>
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {link && (
          <Button asChild>
            <Link href={localePath(locale, link.href)} prefetch={false}>
              {link.label}
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link href={backHref}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {backLabel}
          </Link>
        </Button>
      </div>
    </section>
  );
}
