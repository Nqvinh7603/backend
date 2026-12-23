import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { BuyCourseButton } from "./buy-button";
import { courseStrings } from "./strings";
import type { CourseOutline } from "./types";

// Giá, đang có quyền gì, và nút mua. Đã mua thì không còn giá. Đang mở theo Max vẫn mua được để giữ mãi (nút viền).
export function BuyPanel({ locale, course }: { locale: Locale; course: CourseOutline }) {
  const t = courseStrings(locale);
  const { access, priceVnd, listPriceVnd } = course;
  if (access.owned) return <p className="text-ui font-medium text-foreground">{t.buy.owned}</p>;
  const status = access.maxUntil ? t.buy.byMax(formatProLastDay(locale, access.maxUntil)) : access.maxFrom ? t.buy.maxSoon(formatDay(locale, access.maxFrom)) : access.staff ? t.buy.staff : null;
  return (
    <div>
      {status && <p className="mb-3 text-ui font-medium text-foreground">{status}</p>}
      {priceVnd === null ? (
        <p className="text-item text-foreground">{t.notOnSale}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-title-sm text-foreground tabular-nums">{formatVnd(priceVnd)}</span>
            {priceVnd < listPriceVnd && (
              <span className="text-ui text-muted-foreground tabular-nums">
                {t.buy.early}. {t.buy.regular(formatVnd(listPriceVnd))}
              </span>
            )}
          </p>
          <BuyCourseButton plan={course.plan} locale={locale} variant={access.maxUntil ? "outline" : "default"} label={access.maxUntil ? t.buy.keep(formatVnd(priceVnd)) : t.buy.action(formatVnd(priceVnd))} className="mt-4 w-full" />
        </>
      )}
      <p className="mt-4 text-ui text-pretty text-muted-foreground">{t.buy.once}</p>
      {!access.maxUntil && !access.maxFrom && <p className="mt-2 text-ui text-pretty text-muted-foreground">{t.buy.max}</p>}
    </div>
  );
}

// Ngày bắt đầu: đúng ngày đó theo giờ Việt Nam (formatProLastDay lùi một giây vì dành cho ngày cuối).
const formatDay = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
