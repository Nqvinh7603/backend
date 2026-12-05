"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";
import { BANNER_DISMISS_KEY, bannerText, isBannerVisible, isSafeLink, localizedLink, type SiteBanner } from "./banner";

const LABELS = { vi: { close: "Đóng thông báo", open: "Xem" }, en: { close: "Dismiss notice", open: "See more" } } as const;

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}
// Không ghi được localStorage (chế độ riêng tư): vẫn ẩn trong lần xem này nhờ biến này.
let dismissedThisVisit: string | null = null;
function readDismissed() {
  if (dismissedThisVisit) return dismissedThisVisit;
  try {
    return localStorage.getItem(BANNER_DISMISS_KEY);
  } catch {
    return null;
  }
}
function dismiss(id: number) {
  dismissedThisVisit = String(id);
  try {
    localStorage.setItem(BANNER_DISMISS_KEY, String(id));
  } catch {
    // Bỏ qua: dismissedThisVisit vẫn giữ trạng thái đã đóng.
  }
  listeners.forEach((notify) => notify());
}
const noop = () => () => undefined;
// Giờ lúc tải trang ở trình duyệt (đủ để bỏ banner đã quá hạn trong bản cache); trên server là null.
const loadedAt = typeof window === "undefined" ? null : Date.now();

// Dải thông báo trên đầu mọi trang (khách và thành viên), nội dung do quản trị đặt. Đóng thì nhớ theo id banner ở trình duyệt.
export function SiteBannerBar({ banner, locale }: { banner: SiteBanner | null; locale: Locale }) {
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => null);
  const now = useSyncExternalStore(noop, () => loadedAt, () => null);
  if (!isBannerVisible(banner, dismissed, now)) return null;
  const text = LABELS[locale];
  const message = bannerText(banner, locale);
  const link = isSafeLink(banner.link) ? localizedLink(locale, banner.link) : null;

  return (
    <div role="region" aria-label={message} className="flex items-center gap-3 border-b border-primary/25 bg-primary/8 px-4 py-2 text-ui text-foreground sm:px-6">
      <p className="min-w-0 flex-1 leading-6">
        {link ? (
          <Link href={link} prefetch={false} className="group font-medium hover:underline hover:underline-offset-4">
            {message}
            <span className="ml-2 inline-flex items-center gap-1 font-semibold whitespace-nowrap text-primary">
              {text.open}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        ) : (
          <span className="font-medium">{message}</span>
        )}
      </p>
      <button type="button" onClick={() => dismiss(banner.id)} aria-label={text.close} title={text.close} className="-mr-1.5 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground">
        <X className="size-4" />
      </button>
    </div>
  );
}
