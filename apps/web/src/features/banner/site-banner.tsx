"use client";

import { ArrowRight, Check, Copy, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { DailyOptInBar } from "@/features/account/optin-prompt";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { BANNER_DISMISS_KEY, bannerAudienceOf, bannerText, formatCountdown, isBannerVisible, isSafeLink, localizedLink, pickBanner, splitOnCode, voucherCode, type SiteBanner } from "./banner";

const LABELS = {
  vi: { close: "Đóng thông báo", offer: "Ưu đãi", notice: "Thông báo", openPro: "Mở Pro", open: "Xem", copy: (code: string) => `Chép mã ${code}`, copied: "Đã chép", copiedCode: (code: string) => `Đã chép mã ${code}` },
  en: { close: "Dismiss notice", offer: "Offer", notice: "Notice", openPro: "Open Pro", open: "See more", copy: (code: string) => `Copy code ${code}`, copied: "Copied", copiedCode: (code: string) => `Copied code ${code}` },
} as const;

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

// Dải thông báo trên đầu mọi trang, nội dung do quản trị đặt, mỗi đối tượng một banner (khách, thành viên chưa Pro, Pro, Max).
// Chọn ở trình duyệt theo người xem (đã áp "xem với vai trò"), nên trang vẫn cache chung được; lúc chưa biết người xem chỉ hiện
// banner dành cho cả bốn đối tượng. Đóng thì nhớ theo id banner ở trình duyệt. Không có banner: chỗ này nhường cho dải mời nhận
// email (lần ghé đầu tiên trong ngày, optin-prompt.tsx), nên hai dải không bao giờ chồng nhau.
export function SiteBannerBar({ banners, locale }: { banners: readonly SiteBanner[]; locale: Locale }) {
  const { user, isLoading } = useCurrentUser();
  const banner = pickBanner(banners, isLoading ? null : bannerAudienceOf(user));
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => null);
  const now = useSyncExternalStore(noop, () => loadedAt, () => null);
  if (!isBannerVisible(banner, dismissed, now)) return <DailyOptInBar locale={locale} />;
  return <BannerStrip banner={banner} locale={locale} onDismiss={() => dismiss(banner.id)} />;
}

// Hình của dải, dùng chung cho site và ô xem trước ở Hệ thống › Banner. Bám bề rộng khung chứa (container query), không bề rộng
// màn hình: hẹp (điện thoại, hộp thoại) là hai dòng — câu một dòng, dưới là mã, đếm ngược, link; rộng là một dòng có nhãn.
export function BannerStrip({ banner, locale, onDismiss }: { banner: SiteBanner; locale: Locale; onDismiss: () => void }) {
  const text = LABELS[locale];
  const message = bannerText(banner, locale);
  const link = isSafeLink(banner.link) ? localizedLink(locale, banner.link) : null;
  const code = voucherCode(banner.link);
  const parts = splitOnCode(message, code);
  const isPro = /^\/(en\/)?(me\/)?pro(\/|\?|$)/.test(link ?? "");
  const hasMeta = Boolean(code || link || banner.endsAt);

  return (
    <div role="region" aria-label={message} className="@container border-b border-primary/20 bg-primary-light text-foreground">
      {/* Rộng: cao đúng 56px tính cả viền (như đầu sidebar h-14), để hai đường kẻ ngang thẳng hàng. */}
      <div className="flex items-start gap-2 py-2 pr-2 pl-4 @xl:min-h-[55px] @xl:items-center @xl:gap-4 @xl:pr-3 @xl:pl-6">
        <div className="min-w-0 flex-1 @xl:flex @xl:items-center @xl:gap-4">
          <span className="hidden shrink-0 text-label text-primary @xl:inline">{code ? text.offer : text.notice}</span>
          <span aria-hidden className="hidden h-4 w-px shrink-0 bg-primary/25 @xl:block" />
          <p title={message} className="truncate text-ui leading-6 font-medium @xl:min-w-0 @xl:flex-1 @xl:overflow-visible @xl:whitespace-normal @xl:text-pretty">
            {parts && code ? (
              <>
                {parts[0]}
                <span className="hidden align-top @xl:inline-flex">
                  <CodeChip code={code} locale={locale} />
                </span>
                <span className="font-mono font-semibold tracking-wide @xl:hidden">{code}</span>
                {parts[1]}
              </>
            ) : (
              message
            )}
          </p>
          {hasMeta && (
            <div className="mt-1.5 flex min-h-6 items-center gap-3 @xl:mt-0 @xl:shrink-0 @xl:gap-4">
              {code && (
                <span className={cn("inline-flex", parts && "@xl:hidden")}>
                  <CodeChip code={code} locale={locale} />
                </span>
              )}
              {banner.endsAt && <Countdown endsAt={banner.endsAt} locale={locale} />}
              {link && (
                <Link href={link} prefetch={false} className="group ml-auto inline-flex min-h-6 items-center gap-1 text-ui font-semibold whitespace-nowrap text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 @xl:ml-0">
                  {isPro ? text.openPro : text.open}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" aria-hidden />
                </Link>
              )}
            </div>
          )}
        </div>
        <button type="button" onClick={onDismiss} aria-label={text.close} title={text.close} className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-primary/10 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}

// Mã ưu đãi bấm để chép. "Đã chép" chồng cùng ô lưới với mã: ô rộng bằng chữ dài hơn, đổi chữ không xô câu.
function CodeChip({ code, locale }: { code: string; locale: Locale }) {
  const text = LABELS[locale];
  const { isCopied, copy } = useCopy();
  return (
    <button type="button" onClick={() => void copy(code)} aria-label={text.copy(code)} title={text.copy(code)} className="inline-flex h-6 cursor-pointer items-center gap-1.5 border border-primary/30 bg-card px-1.5 align-top text-meta text-foreground outline-none transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none">
      <span className="grid">
        <span className={cn("col-start-1 row-start-1 font-mono font-semibold tracking-wide", isCopied && "invisible")}>{code}</span>
        <span aria-hidden className={cn("col-start-1 row-start-1 font-medium text-success", !isCopied && "invisible")}>
          {text.copied}
        </span>
      </span>
      {isCopied ? <Check className="size-3.5 text-success" aria-hidden /> : <Copy className="size-3.5 text-muted-foreground" aria-hidden />}
      <span className="sr-only" role="status">
        {isCopied ? text.copiedCode(code) : ""}
      </span>
    </button>
  );
}

// Đồng hồ giây chung cho mọi đếm ngược; trên server null nên lần vẽ đầu không có số, số hiện sau khi trang chạy ở trình duyệt.
function subscribeSecond(onTick: () => void) {
  const timer = window.setInterval(onTick, 1000);
  return () => window.clearInterval(timer);
}
const currentSecond = () => Math.floor(Date.now() / 1000);

// "còn 6 ngày" / ngày cuối "còn 12:34:56". aria-live tắt: không đọc mỗi giây cho trình đọc màn hình.
function Countdown({ endsAt, locale }: { endsAt?: string | null; locale: Locale }) {
  const second = useSyncExternalStore(subscribeSecond, currentSecond, () => null);
  const label = second === null ? null : formatCountdown(endsAt, second * 1000, locale);
  if (!label) return null;
  const isLastDay = /\d:\d/.test(label);
  return (
    <span aria-live="off" className={cn("text-meta font-medium whitespace-nowrap tabular-nums", isLastDay ? "text-foreground" : "text-muted-foreground")}>
      {label}
    </span>
  );
}
