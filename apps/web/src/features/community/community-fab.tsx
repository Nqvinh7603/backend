"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/i18n";
import { communityStrings } from "./community";
import { CommunityLink } from "./community-link";
import { DiscordLogo } from "./discord-logo";
import { FAB_DISMISS_KEY, isFabDismissed, isFabHiddenOn } from "./fab-visibility";

// Báo cho các nút đang vẽ khi người dùng bấm ✕ ở tab này (sự kiện "storage" chỉ bắn sang tab khác).
const DISMISS_EVENT = "sr:discord-fab-dismissed";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(DISMISS_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(DISMISS_EVENT, onChange);
  };
}

function isDismissedNow() {
  try {
    return isFabDismissed(localStorage.getItem(FAB_DISMISS_KEY), Date.now());
  } catch {
    return false;
  }
}

function dismiss() {
  try {
    localStorage.setItem(FAB_DISMISS_KEY, String(Date.now()));
  } catch {
    // Trình duyệt chặn lưu trữ: nút chỉ ẩn đến khi tải lại trang.
  }
  window.dispatchEvent(new Event(DISMISS_EVENT));
}

// Nút Discord nổi góc phải dưới, vẽ từ khung app trên mọi trang trừ màn làm việc (fab-visibility.ts).
// Máy tính: viên thuốc logo + "Cộng đồng Discord", khung kẻ tóc trên nền thẻ, không gradient/bóng sáng.
// Điện thoại: nút tròn 48px ngay trên thanh tab đáy (h-16, đã gồm vùng an toàn). ✕ ẩn 14 ngày.
// Server và lần vẽ đầu ở trình duyệt không vẽ gì (snapshot server = đã ẩn), nên không lệch hydrate.
export function CommunityFab({ locale, pathname }: { locale: Locale; pathname: string }) {
  const isDismissed = useSyncExternalStore(subscribe, isDismissedNow, () => true);
  if (isDismissed || isFabHiddenOn(pathname)) return null;
  const text = communityStrings(locale);
  return (
    <div className="community-fab group fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 lg:right-6 lg:bottom-6">
      <CommunityLink
        surface="fab"
        newTabLabel={text.newTab}
        className="flex size-12 items-center justify-center rounded-full border border-border bg-card text-ui font-medium text-foreground shadow-sm transition-colors hover:bg-item-hover lg:h-10 lg:w-auto lg:gap-2 lg:pr-9 lg:pl-3.5"
      >
        <DiscordLogo className="size-6 lg:size-5" />
        <span className="max-lg:sr-only">{text.cta}</span>
      </CommunityLink>
      <button
        type="button"
        onClick={dismiss}
        aria-label={text.dismiss}
        title={text.dismiss}
        className="absolute -top-1.5 -right-1.5 flex size-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground lg:top-1/2 lg:right-1.5 lg:size-7 lg:-translate-y-1/2 lg:border-0 lg:bg-transparent"
      >
        <X className="size-3 lg:size-3.5" />
      </button>
    </div>
  );
}
