"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { withDeals } from "./auto-deal";
import { maxUpgradeCopy, maxUpgradeKey, pickMaxUpgrade } from "./max-upgrade";
import { useUpsellSlot } from "./upsell-slot";
import { useAutoDeals } from "./use-plan-offer";
import { useProStatus } from "./use-pro-status";

const DISMISSED = "sr-max-upgrade-dismissed";

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED);
  } catch {
    return null;
  }
}

// Thẻ "Lên Pro Max" ở Hôm nay, chỉ ở trình duyệt, chỉ cho chính tài khoản đang có Pro: giá Max đang bán, Pro còn lại
// tạm dừng bao nhiêu ngày (server tính), nút tới trang thanh toán đúng gói Max. Là bảng mời chủ động nên qua trần bảng mời (upsell-slot).
// Đóng = ẩn trên máy này cho đúng số tiền đó (localStorage, tiện ích riêng của người xem); số tiền đổi thì hiện lại.
export function MaxUpgradeCard({ locale }: { locale: Locale }) {
  const { user, realUser } = useCurrentUser();
  const isOwnAccount = Boolean(user && user.id === realUser?.id);
  const isAsked = isOwnAccount && isProUser(user);
  const { status } = useProStatus(locale, isAsked);
  // Chờ cả giá đang tự áp: gói mời và số tiền trên thẻ phải là số người này trả, không đổi sau khi đã hiện.
  const deals = useAutoDeals(locale, isAsked);
  const upgrade = status && deals ? pickMaxUpgrade({ ...status, plans: withDeals(status.plans, deals) }) : null;
  // Đọc một lần khi gắn: thẻ chỉ hiện sau khi /api/pro/status về, nên lần vẽ đầu ở server và trình duyệt đều trống (không lệch).
  const [dismissed, setDismissed] = useState<string | null>(() => (typeof window === "undefined" ? null : readDismissed()));
  const key = upgrade ? maxUpgradeKey(upgrade) : null;
  const isVisible = Boolean(upgrade && key && dismissed !== key);
  const slot = useUpsellSlot("max_upgrade", { proactive: true, enabled: isVisible });
  if (!upgrade || !key || !isVisible || slot !== true) return null;

  const copy = maxUpgradeCopy(locale, upgrade);
  function dismiss() {
    setDismissed(key);
    try {
      localStorage.setItem(DISMISSED, key!);
    } catch {
      // Không lưu được (chế độ riêng tư): chỉ ẩn trong lần xem này.
    }
  }

  return (
    <section aria-labelledby="max-upgrade-title" className="mb-6 flex items-start gap-4 border border-border bg-card px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1">
        <h2 id="max-upgrade-title" className="text-item text-foreground tabular-nums wrap-anywhere">
          {copy.title}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground tabular-nums">{copy.body}</p>
        <Button asChild size="sm" className="mt-3">
          <Link href={localePath(locale, copy.href)} prefetch={false}>
            {copy.action}
          </Link>
        </Button>
      </div>
      <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground" aria-label={copy.dismiss} title={copy.dismiss} onClick={dismiss}>
        <X />
      </Button>
    </section>
  );
}
