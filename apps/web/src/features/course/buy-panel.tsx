import { Check } from "lucide-react";
import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { BuyCourseButton } from "./buy-button";
import { formatHours, totalHours } from "./curriculum";
import { courseStrings } from "./strings";
import type { CourseOutline } from "./types";

// Giá, đang có quyền gì, và nút mua. Đã mua thì không còn giá. Đang mở theo Max vẫn mua được để giữ mãi (nút viền).
export function BuyPanel({ locale, course, hasIncludes = false }: { locale: Locale; course: CourseOutline; hasIncludes?: boolean }) {
  const t = courseStrings(locale);
  const { access, priceVnd, listPriceVnd } = course;
  if (access.owned) return <p className="text-ui font-medium text-foreground">{t.buy.owned}</p>;
  const status = access.maxUntil ? t.buy.byMax(formatProLastDay(locale, access.maxUntil)) : access.maxFrom ? t.buy.maxSoon(formatDay(locale, access.maxFrom)) : access.staff ? t.buy.staff : null;
  const hours = totalHours(course.chapters);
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
      {hasIncludes && course.chapters.length > 0 && (
        <ul className="mt-4 grid gap-2 border-t border-border pt-4 text-ui text-foreground">
          {t.buy.includes([t.chapters.count(course.chapters.length), hours && t.chapters.hours(formatHours(hours))].filter(Boolean).join(", ")).map((item) => (
            <li key={item} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
              <Check className="mt-1 size-4 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 text-pretty tabular-nums">{item}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-ui text-pretty text-muted-foreground">{t.buy.once}</p>
      {!access.maxUntil && !access.maxFrom && <p className="mt-2 text-ui text-pretty text-muted-foreground">{t.buy.max}</p>}
    </div>
  );
}

// Ngày bắt đầu: đúng ngày đó theo giờ Việt Nam (formatProLastDay lùi một giây vì dành cho ngày cuối).
const formatDay = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));
