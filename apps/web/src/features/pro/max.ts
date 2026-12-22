// Pro Max · Thực chiến (chủ dự án duyệt 09/12/2026): phần thuần cho web. Server (API) mới là nơi quyết quyền và giá;
// ở đây chỉ đọc đúng dữ liệu API trả để hiện chữ: Max chạy trên Pro. Từ 22/12/2026 mọi Pro còn lại (trả phí hay tặng) tạm
// dừng khi Max chạy và chạy tiếp khi Max hết; không trừ tiền Pro vào giá Max.
import { formatProLastDay } from "@/lib/pro-expiry";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { formatVnd, isMaxPlan, type MaxDiscount, type ProKeep, type ProPlan, type ProStatus, type ProOrder } from "./types";

export const maxPlansOnly = (plans: ProPlan[]) => plans.filter(isMaxPlan);

// Ngày (không giờ) theo giờ Việt Nam: "chạy tiếp từ 09/01/2027".
export function formatDay(locale: Locale, iso: string) {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

// Giờ và ngày hết ưu đãi ra mắt (ngày thật, không bịa): "23:59 16/12/2026".
export function formatDeadline(locale: Locale, iso: string) {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false }).format(new Date(iso));
}

export function maxStrings(locale: Locale) {
  return locale === "vi"
    ? {
        name: "Pro Max · Thực chiến",
        badge: "Thực chiến",
        pro: "Pro",
        tab: "Max · Thực chiến",
        tiers: "Chọn tầng gói",
        proTagline: "Câu chuyên sâu, phỏng vấn thử bấm giờ, chấm bài tự động.",
        compare: "So sánh Pro và Max",
        tagline: "Mọi bài Review PR, mọi lab xử lý sự cố, huy hiệu kỹ năng trên hồ sơ. Gồm luôn mọi thứ của Pro.",
        keep: (days: number, from: string) => `Pro còn ${days} ngày của bạn được giữ, chạy tiếp từ ${from}.`,
        keepLifetime: (from: string) => `Pro trọn đời của bạn được giữ nguyên, chạy tiếp từ ${from}.`,
        launch: (percent: number, until: string) => `Ưu đãi ra mắt -${percent}%, đến ${until}`,
        lifetimeDiscount: (percent: number) => `Giảm ${percent}% cho người có Pro trọn đời`,
        activeUntil: (day: string) => `Pro Max đến hết ngày ${day}.`,
        thenPro: (days: number, day: string) => `Sau đó Pro thêm ${days} ngày, đến hết ngày ${day}.`,
        thenLifetime: "Sau đó Pro trọn đời chạy tiếp.",
        maxUntilAfter: (day: string) => `Sau khi trả, Pro Max dùng đến hết ngày ${day}.`,
        lifetimeProOnly: "Bạn đã có Pro trọn đời, không cần mua thêm gói Pro. Pro Max vẫn mua được, giảm 20%.",
        noRefund: "Không tự gia hạn, không trừ tiền gì thêm. Thanh toán là cuối cùng, site không cam kết hoàn tiền.",
        cta: "Chọn Pro Max",
        soon: "Sắp có",
      }
    : {
        name: "Pro Max",
        badge: "Hands-on",
        pro: "Pro",
        tab: "Max · Hands-on",
        tiers: "Choose a tier",
        proTagline: "In-depth questions, timed mock interviews, automatic grading.",
        compare: "Compare Pro and Max",
        tagline: "Every Review PR exercise, every incident lab, skill badges on your profile. Includes everything in Pro.",
        keep: (days: number, from: string) => `Your remaining ${days === 1 ? "1 day" : `${days} days`} of Pro are kept and resume on ${from}.`,
        keepLifetime: (from: string) => `Your lifetime Pro is kept and resumes on ${from}.`,
        launch: (percent: number, until: string) => `Launch offer -${percent}%, until ${until}`,
        lifetimeDiscount: (percent: number) => `${percent}% off for Lifetime Pro members`,
        activeUntil: (day: string) => `Pro Max through ${day}.`,
        thenPro: (days: number, day: string) => `Then ${days === 1 ? "1 more day" : `${days} more days`} of Pro, through ${day}.`,
        thenLifetime: "Then your lifetime Pro continues.",
        maxUntilAfter: (day: string) => `Once paid, Pro Max runs through ${day}.`,
        lifetimeProOnly: "You already have Lifetime Pro, so there is no Pro plan to buy. Pro Max is still available, 20% off.",
        noRefund: "No auto-renewal, nothing more is charged. Payments are final; the site does not promise refunds.",
        cta: "Choose Pro Max",
        soon: "Coming soon",
      };
}

// "Pro còn N ngày của bạn được giữ, chạy tiếp từ dd/MM/yyyy" cho một gói Max (null = không có Pro để giữ).
export function keepLine(locale: Locale, keep: ProKeep | null | undefined) {
  if (!keep) return null;
  const m = maxStrings(locale);
  const from = formatDay(locale, keep.resumesAt);
  return keep.lifetime ? m.keepLifetime(from) : keep.days > 0 ? m.keep(keep.days, from) : null;
}

// Dòng giảm giá Max không cần mã: ưu đãi ra mắt (có ngày hết thật) hoặc -20% cho Pro trọn đời.
export function discountLine(locale: Locale, discount: MaxDiscount | null | undefined) {
  if (!discount) return null;
  const m = maxStrings(locale);
  if (discount.kind === "launch") return discount.endsAt ? m.launch(discount.percentOff ?? 30, formatDeadline(locale, discount.endsAt)) : null;
  return m.lifetimeDiscount(discount.percentOff ?? 20);
}

// Dòng trạng thái Max ở đầu trang thanh toán: "Pro Max đến hết ngày X. Sau đó Pro thêm N ngày, đến hết ngày Y."
export function maxStatusLines(locale: Locale, max: ProStatus["max"]) {
  if (!max) return [];
  const m = maxStrings(locale);
  const lines = [m.activeUntil(formatProLastDay(locale, max.until))];
  if (max.proLifetime) lines.push(m.thenLifetime);
  else if (max.proAfter && max.proUntil) lines.push(m.thenPro(max.proDays, formatProLastDay(locale, max.proUntil)));
  return lines;
}

// Gói chọn sẵn ở trang thanh toán: người có Pro trọn đời không mua được gói Pro nữa, nên chọn gói Max đầu tiên.
export function defaultPlan(plans: ProPlan[], popular: string, hasLifetime: boolean) {
  const pool = hasLifetime ? maxPlansOnly(plans) : plans.filter((plan) => !isMaxPlan(plan));
  return (pool.find((plan) => plan.code === popular) ?? pool[0] ?? plans[0])?.code;
}

// Đơn Max tạo trước 22/12/2026 (luật cũ) đã trừ tiền Pro còn lại: vẫn ghi rõ để số tiền trên QR không khó hiểu.
export function oldCreditLine(locale: Locale, order: Pick<ProOrder, "tier" | "creditVnd" | "creditDays" | "weekCredit">): string | null {
  if (order.tier !== "MAX" || order.weekCredit || !order.creditVnd) return null;
  const amount = formatVnd(order.creditVnd);
  return locale === "vi" ? `Đơn này đã trừ ${amount} (Pro còn lại ${order.creditDays ?? 0} ngày lúc tạo đơn).` : `${amount} is already taken off this order (${order.creditDays ?? 0} days of Pro left when it was created).`;
}
