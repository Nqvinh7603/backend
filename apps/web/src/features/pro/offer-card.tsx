"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { isOfferCardVisible, offerCopy, offerStrings } from "./offer";
import { useUpsellSlot } from "./upsell-slot";
import { useLaunchOffer } from "./use-launch-offer";

// Thẻ ưu đãi Pro ở Hôm nay, chỉ vẽ ở trình duyệt (HTML cache của khách không đổi): thành viên đã dùng thử Pro hoặc gặp khung
// khoá, chưa có Pro, ưu đãi còn hạn (server quyết qua offer.card). Giá, mã, số ngày lấy từ cấu hình ưu đãi, không viết cứng.
// Đóng = ẩn ưu đãi này cho tài khoản (mọi máy); ưu đãi mới hiện lại. Bảng mời chủ động: qua trần (upsell-slot.ts), nên
// không hiện trong 3 ngày đầu sau đăng ký và nhường chỗ nếu hôm nay đã có một bảng mời khác.
export function OfferCard({ locale }: { locale: Locale }) {
  const { user, realUser } = useCurrentUser();
  // Chế độ "xem với vai trò": không hiện, để chủ site không lỡ tay ẩn thẻ hộ thành viên.
  const isOwnAccount = Boolean(user && user.id === realUser?.id);
  const offer = useLaunchOffer(isOwnAccount);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const isVisible = isOwnAccount && isOfferCardVisible(offer, dismissedKey);
  const slot = useUpsellSlot("offer_card", { proactive: true, enabled: isVisible });
  if (!isVisible || slot !== true || !offer) return null;

  const text = offerStrings(locale);
  const copy = offerCopy(locale, offer);

  function dismiss() {
    if (!offer) return;
    setDismissedKey(offer.key);
    // Ẩn ngay; lỗi mạng thì lần mở sau thẻ hiện lại, không cần báo.
    api("/pro/offer/dismiss", { method: "POST", body: { key: offer.key } }).catch(() => undefined);
  }

  return (
    <section aria-labelledby="offer-title" className="mb-6 flex items-start gap-4 border border-border bg-card px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1">
        <h2 id="offer-title" className="text-item text-foreground tabular-nums">
          {copy.title}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">
          {copy.body} <span className="tabular-nums">{copy.detail}</span>
        </p>
        <Button asChild size="sm" className="mt-3">
          <Link href={localePath(locale, "/pro/")} prefetch={false}>
            {text.see}
          </Link>
        </Button>
      </div>
      <Button variant="ghost" size="icon" className="-mt-1 -mr-2 shrink-0 text-muted-foreground" aria-label={text.dismiss} title={text.dismiss} onClick={dismiss}>
        <X />
      </Button>
    </section>
  );
}
