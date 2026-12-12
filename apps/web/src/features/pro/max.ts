// Pro Max · Thực chiến (chủ dự án duyệt 09/12/2026): phần thuần cho web. Server (API) mới là nơi quyết quyền và giá;
// ở đây chỉ đọc đúng dữ liệu API trả để hiện chữ: Max chạy trên Pro. Từ 12/12/2026 Pro trả phí còn lại được quy ra tiền
// trừ vào giá Max (và dùng hết), Pro tặng được giữ và chạy tiếp khi Max hết.
import { formatProLastDay } from "@/lib/pro-expiry";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { formatVnd, isMaxPlan, type MaxCredit, type MaxDiscount, type ProKeep, type ProPlan, type ProStatus } from "./types";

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
        proTagline: "Mọi câu chuyên sâu, phỏng vấn thử bấm giờ, chấm bài tự động.",
        compare: "So sánh Pro và Max",
        tagline: "Mọi bài Review PR, mọi lab xử lý sự cố, huy hiệu kỹ năng trên hồ sơ. Gồm luôn mọi thứ của Pro.",
        onTop: "Chạy trên Pro: Pro trả phí còn lại được trừ vào giá Max; Pro tặng được giữ, chạy tiếp khi Max hết.",
        credit: (price: string, days: number, used: string, pay: string, combo = false) => `Giá Max ${price} → trừ ${combo ? "phần Pro trong combo còn lại" : "Pro còn lại"} ${days} ngày (−${used}) → Bạn trả ${pay}.`,
        creditForfeited: "Phần dư không hoàn.",
        keep: (days: number, from: string) => `Pro còn ${days} ngày của bạn được giữ, chạy tiếp từ ${from}.`,
        keepLifetime: (from: string) => `Pro trọn đời của bạn được giữ nguyên, chạy tiếp từ ${from}.`,
        launch: (percent: number, until: string) => `Ưu đãi ra mắt -${percent}%, đến ${until}`,
        lifetimeDiscount: (percent: number) => `Giảm ${percent}% cho người có Pro trọn đời`,
        activeUntil: (day: string) => `Pro Max đến hết ngày ${day}.`,
        thenPro: (days: number, day: string) => `Sau đó Pro thêm ${days} ngày, đến hết ngày ${day}.`,
        thenLifetime: "Sau đó Pro trọn đời chạy tiếp.",
        maxUntilAfter: (day: string) => `Sau khi trả, Pro Max dùng đến hết ngày ${day}.`,
        lifetimeProOnly: "Bạn đã có Pro trọn đời, không cần mua thêm gói Pro. Pro Max vẫn mua được, giảm 20%.",
        noRefund: "Không tự gia hạn, không hoàn tiền: hết hạn là thôi, không trừ tiền gì thêm.",
        cta: "Chọn Pro Max",
        soon: "Sắp có",
      }
    : {
        name: "Pro Max",
        badge: "Hands-on",
        pro: "Pro",
        tab: "Max · Hands-on",
        tiers: "Choose a tier",
        proTagline: "Every in-depth question, timed mock interviews, automatic grading.",
        compare: "Compare Pro and Max",
        tagline: "Every Review PR exercise, every incident lab, skill badges on your profile. Includes everything in Pro.",
        onTop: "Runs on top of Pro: your remaining paid Pro comes off the Max price; gifted Pro is kept and resumes when Max ends.",
        credit: (price: string, days: number, used: string, pay: string, combo = false) => `Max price ${price} → minus ${combo ? "the Pro part of your combo left" : "your remaining Pro"}, ${days === 1 ? "1 day" : `${days} days`} (−${used}) → You pay ${pay}.`,
        creditForfeited: "The rest is not refunded.",
        keep: (days: number, from: string) => `Your remaining ${days === 1 ? "1 day" : `${days} days`} of Pro are kept and resume on ${from}.`,
        keepLifetime: (from: string) => `Your lifetime Pro is kept and resumes on ${from}.`,
        launch: (percent: number, until: string) => `Launch offer -${percent}%, until ${until}`,
        lifetimeDiscount: (percent: number) => `${percent}% off for Lifetime Pro members`,
        activeUntil: (day: string) => `Pro Max through ${day}.`,
        thenPro: (days: number, day: string) => `Then ${days === 1 ? "1 more day" : `${days} more days`} of Pro, through ${day}.`,
        thenLifetime: "Then your lifetime Pro continues.",
        maxUntilAfter: (day: string) => `Once paid, Pro Max runs through ${day}.`,
        lifetimeProOnly: "You already have Lifetime Pro, so there is no Pro plan to buy. Pro Max is still available, 20% off.",
        noRefund: "No auto-renewal, no refunds: it simply ends, nothing more is charged.",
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

// Giá Max sau khi trừ Pro trả phí còn lại, theo đúng luật của API (MaxCredit): giá sau ưu đãi (price) trừ giá trị Pro,
// không dưới 1.000đ; phần dư mất. price lấy từ giá đang hiện (có thể đã áp mã người dùng nhập), nên khớp đơn API sẽ tạo.
export const MIN_PRICE_VND = 1000;

export function creditBreakdown(credit: MaxCredit | null | undefined, price: number) {
  if (!credit || credit.valueVnd <= 0 || credit.days <= 0) return null;
  const pay = price <= MIN_PRICE_VND ? price : Math.max(MIN_PRICE_VND, price - credit.valueVnd);
  const used = price - pay;
  return used > 0 ? { price, days: credit.days, used, pay, forfeited: credit.valueVnd - used, combo: credit.combo === true } : null;
}

// "Giá Max 174.000đ → trừ Pro còn lại 80 ngày (−70.222đ) → Bạn trả 103.778đ." (+ "Phần dư không hoàn." khi có dư).
// Pro đến từ combo Pro + sổ tay (credit.combo): "trừ phần Pro trong combo còn lại…" (chỉ phần Pro được quy đổi, sổ tay giữ nguyên).
export function creditLine(locale: Locale, breakdown: ReturnType<typeof creditBreakdown>) {
  if (!breakdown) return null;
  const m = maxStrings(locale);
  const line = m.credit(formatVnd(breakdown.price), breakdown.days, formatVnd(breakdown.used), formatVnd(breakdown.pay), breakdown.combo);
  return breakdown.forfeited > 0 ? `${line} ${m.creditForfeited}` : line;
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
