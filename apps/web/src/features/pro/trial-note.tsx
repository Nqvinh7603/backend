"use client";

import { Sparkles } from "lucide-react";
import Link from "next/link";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CHECKOUT_PATH } from "./lock-panel";
import type { TrialKind } from "./upsell";
import { upsellStrings } from "./upsell-strings";
import { useProStatus } from "./use-pro-status";

// Một dòng nhỏ "Còn N lượt dùng thử Pro hôm nay" ở chỗ thành viên chưa Pro đang dùng thử (câu chuyên sâu, bài code Pro,
// Phỏng vấn thử). Pro / quản trị / khách: không hiện. API cũ (chưa có lượt thử): không hiện.
export function TrialNote({ locale, kind, remaining, note, className }: { locale: Locale; kind: TrialKind; remaining?: number; note?: string; className?: string }) {
  const text = upsellStrings(locale);
  const { user } = useCurrentUser();
  const isMember = Boolean(user) && !isProUser(user);
  const { status } = useProStatus(locale, isMember && remaining === undefined);
  const left = remaining ?? status?.trial?.[kind]?.remaining;
  if (!isMember || left === undefined) return null;
  return <TrialLine locale={locale} text={`${note ?? text.trialNote[kind]} ${text.remaining(left)}.`} className={className} />;
}

export function TrialLine({ locale, text, className }: { locale: Locale; text: string; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-primary bg-primary-light px-3 py-2 text-desc text-foreground", className)} role="status">
      <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1">{text}</span>
      <Link href={localePath(locale, CHECKOUT_PATH)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
        {upsellStrings(locale).upgrade}
      </Link>
    </p>
  );
}
