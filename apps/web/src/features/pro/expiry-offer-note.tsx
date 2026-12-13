"use client";

import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { DealCountdown } from "./deal-countdown";
import { expiryCopy, type ExpiryNote } from "./expiry-offer";

// Khung ưu đãi riêng khi Pro dùng thử hết hạn, ở /me/pro (trang thanh toán) và thẻ Hôm nay. OFFER: "Ưu đãi riêng cho bạn:
// Pro 3 tháng 79k, còn hh:mm" (đếm ngược) + một câu giá; REMINDER (2 ngày trước khi hết): ngày hết và 48 giờ giữ giá 79k.
// action: nút của nơi đặt khung (chọn gói / xem gói); trailing: nút đóng của thẻ Hôm nay.
export function ExpiryOfferNote({ locale, note, action, trailing, as: Tag = "section" }: { locale: Locale; note: ExpiryNote; action?: ReactNode; trailing?: ReactNode; as?: "section" | "div" }) {
  const copy = expiryCopy(locale, note);
  const isOffer = note.stage === "OFFER";
  return (
    <Tag aria-labelledby="expiry-offer-title" className="flex items-start gap-4 border border-primary bg-primary/5 px-4 py-4 sm:px-5">
      <div className="min-w-0 flex-1">
        {isOffer ? (
          <>
            <h2 id="expiry-offer-title" className="text-item text-foreground wrap-anywhere">
              {copy.offer} <DealCountdown until={note.offerEndsAt} locale={locale} format="hm" />
            </h2>
            <p className="mt-1 text-desc text-muted-foreground tabular-nums">{copy.offerBody}</p>
          </>
        ) : (
          <h2 id="expiry-offer-title" className="text-ui font-semibold text-foreground wrap-anywhere">
            {copy.reminder}
          </h2>
        )}
        {action && <div className="mt-3">{action}</div>}
      </div>
      {trailing}
    </Tag>
  );
}
