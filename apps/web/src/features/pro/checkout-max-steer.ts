import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { isOpenOrder, proEndAfter } from "./checkout-flow";
import { creditBreakdown } from "./max";
import { pickMaxUpgrade, type MaxUpgrade } from "./max-upgrade";
import { formatVnd, isLifetime, isMaxPlan, type ProPlan, type ProStatus } from "./types";

// Người đang có Pro trả phí còn dài mở /me/pro (21/12/2026, chủ dự án): không chặn gia hạn (Pro cộng nối tiếp), nhưng mời
// Pro Max trước. Max trừ phần Pro trả phí còn lại vào giá (server tính credit, xem max-upgrade.ts) và mở câu chỉ có ở Max.
// primary: chưa có đơn, không đến từ link ?plan= gói Pro: Max là lựa chọn chính, gói Pro nằm dưới làm "Gia hạn Pro".
// secondary: link ?plan=PRO_* (email nhắc) hoặc đơn Pro đang chờ trả: giữ đúng gói đó, Max chỉ là một thẻ gọn bên trên.
// Pro tặng / cấp tay / dùng thử, Pro trọn đời, Max đang chạy, còn ≤ 30 ngày, quản trị: không mời (trang như cũ).
// Phần thuần: không gọi mạng, now là tham số.

export const STEER_MIN_DAYS = 30;
const DAY_MS = 86_400_000;

export type SteerMode = "primary" | "secondary";
export type MaxSteer = { mode: SteerMode; upgrade: MaxUpgrade; until: string };

type Input = {
  status: ProStatus;
  now: number;
  // Mã gói trên link ?plan= (null = không có).
  requested?: string | null;
};

// Hạn Pro trả phí (expiresAt) khi còn hơn 30 ngày; null khi không đủ điều kiện mời.
export function paidProUntil(status: ProStatus, now: number): string | null {
  if (status.bypass || !status.paymentsEnabled || status.lifetime === true || status.max) return null;
  const entitlement = status.entitlement;
  if (entitlement?.source !== "PAYMENT" || !entitlement.expiresAt) return null;
  const end = Date.parse(entitlement.expiresAt);
  return Number.isFinite(end) && end - now > STEER_MIN_DAYS * DAY_MS ? entitlement.expiresAt : null;
}

export function maxSteer({ status, now, requested }: Input): MaxSteer | null {
  const until = paidProUntil(status, now);
  if (!until) return null;
  const upgrade = pickMaxUpgrade(status);
  if (!upgrade) return null;
  const order = status.order;
  if (isOpenOrder(order)) {
    // Đã báo chuyển khoản thì không chen vào; đơn Max thì đã chọn Max rồi.
    if (order.status !== "PENDING" || order.tier === "MAX") return null;
    return { mode: "secondary", upgrade, until };
  }
  const linked = requested ? status.plans.find((plan) => plan.code === requested) : undefined;
  if (linked) return isMaxPlan(linked) ? null : { mode: "secondary", upgrade, until };
  return { mode: "primary", upgrade, until };
}

// Hạn Pro sau khi gia hạn bằng gói Pro này: nối tiếp sau hạn hiện tại (như API EntitlementService.stackPro). null với gói
// Max hay Pro trọn đời (không có ngày hết).
export function renewalEnd(currentEnd: string | null | undefined, now: number, plan: Pick<ProPlan, "months" | "days" | "tier" | "lifetime">): string | null {
  if (isMaxPlan(plan) || isLifetime(plan)) return null;
  return proEndAfter(currentEnd, now, plan.months, plan.days ?? 0);
}

// Số phải trả cho gói Max mời: tính lại theo giá đang hiện (có thể đã áp mã) bằng đúng luật credit của trang, không có thì
// lấy số server trả.
export function steerPay(upgrade: MaxUpgrade, price: number) {
  return creditBreakdown(upgrade.plan.credit, price)?.pay ?? upgrade.credit.payVnd;
}

const copy = {
  vi: {
    title: (months: number, pay: string) => `Lên Pro Max ${months} tháng, trả ${pay}`,
    why: (until: string, extra: number) => `Bạn còn Pro tới ${until}. Lên Pro Max: phần Pro còn lại được trừ vào giá, mở thêm ${extra > 0 ? `${extra} câu thực chiến senior, ` : ""}Review PR và lab sự cố.`,
    action: "Lên Pro Max",
    switchAction: "Đổi sang Pro Max",
    compact: (months: number, pay: string) => `Hoặc lên Pro Max ${months} tháng, trả ${pay}.`,
    renewal: (until: string) => `Gia hạn Pro (cộng nối tiếp sau ${until})`,
    pickHint: "Chọn Pro Max hoặc một gói gia hạn ở trên rồi tạo mã QR.",
    create: "Tạo mã QR",
  },
  en: {
    title: (months: number, pay: string) => `Move up to Pro Max for ${months} months, pay ${pay}`,
    why: (until: string, extra: number) => `You have Pro until ${until}. With Pro Max the rest of your Pro comes off the price, and you also get ${extra > 0 ? `${extra} hands-on senior questions, ` : ""}Review PR and incident labs.`,
    action: "Move up to Pro Max",
    switchAction: "Switch to Pro Max",
    compact: (months: number, pay: string) => `Or move up to Pro Max for ${months} months, pay ${pay}.`,
    renewal: (until: string) => `Renew Pro (added after ${until})`,
    pickHint: "Pick Pro Max or a renewal plan above, then create the QR.",
    create: "Create the QR",
  },
};

export function maxSteerCopy(locale: Locale, steer: MaxSteer, pay: number, maxQuestions = 0) {
  const text = copy[locale];
  const until = formatProLastDay(locale, steer.until);
  const months = steer.upgrade.plan.months;
  return {
    title: text.title(months, formatVnd(pay)),
    compact: text.compact(months, formatVnd(pay)),
    why: text.why(until, maxQuestions),
    action: text.action,
    switchAction: text.switchAction,
    renewal: text.renewal(until),
    pickHint: text.pickHint,
    create: text.create,
  };
}
