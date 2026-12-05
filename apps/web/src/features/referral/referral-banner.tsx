import { Gift } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { REFERRAL_COOKIE } from "@/features/acquisition/source";
import { localePath, type Locale } from "@/lib/i18n";
import { INVITE_PATH, referralStrings } from "./strings";

// Trang đăng ký: trình duyệt đến từ link mời (cookie sr_rf do proxy đặt, HttpOnly nên chỉ server đọc được).
// Đọc cookie nên phần này động: đặt trong <Suspense>, phần còn lại của trang vẫn dựng sẵn.
export async function ReferralBanner({ locale }: { locale: Locale }) {
  const store = await cookies();
  if (!store.has(REFERRAL_COOKIE)) return null;
  return (
    <p role="status" className="mb-6 flex items-start gap-2.5 border border-primary/40 bg-primary/5 px-4 py-3 text-ui text-foreground">
      <Gift className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      {referralStrings(locale).banner}
    </p>
  );
}

// Một dòng dưới bảng giá / trang thanh toán: lối lấy Pro miễn phí bằng lời mời.
export function ProReferralLine({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <p className={className ?? "mt-3 text-ui text-muted-foreground"}>
      <Link href={localePath(locale, INVITE_PATH)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
        {referralStrings(locale).proLine} →
      </Link>
    </p>
  );
}
