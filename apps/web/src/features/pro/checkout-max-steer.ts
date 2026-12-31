import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { includesCourse } from "./course-offer";
import { isOpenOrder, proEndAfter } from "./checkout-flow";
import { pickMaxUpgrade, type MaxUpgrade } from "./max-upgrade";
import { coursesFor, formatVnd, isLifetime, isMaxPlan, type ProPlan, type ProStatus } from "./types";

// Người đang có Pro trả phí còn dài mở /me/pro (21/12/2026, chủ dự án): không chặn gia hạn (Pro cộng nối tiếp), nhưng mời
// Pro Max trước. Pro còn lại tạm dừng khi Max chạy, không trừ vào giá (22/12/2026, xem max-upgrade.ts).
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
  // Phần trăm giảm của một gói theo báo giá của trang (đã tính giá tự áp): mời gói Max đang giảm trước (max-upgrade.ts).
  discount?: (plan: ProPlan) => number;
};

// Hạn Pro trả phí (expiresAt) khi còn hơn 30 ngày; null khi không đủ điều kiện mời.
export function paidProUntil(status: ProStatus, now: number): string | null {
  if (status.bypass || !status.paymentsEnabled || status.lifetime === true || status.max) return null;
  const entitlement = status.entitlement;
  if (entitlement?.source !== "PAYMENT" || !entitlement.expiresAt) return null;
  const end = Date.parse(entitlement.expiresAt);
  return Number.isFinite(end) && end - now > STEER_MIN_DAYS * DAY_MS ? entitlement.expiresAt : null;
}

export function maxSteer({ status, now, requested, discount }: Input): MaxSteer | null {
  const until = paidProUntil(status, now);
  if (!until) return null;
  const upgrade = pickMaxUpgrade(status, discount);
  if (!upgrade) return null;
  const order = status.order;
  if (isOpenOrder(order)) {
    // Đã báo chuyển khoản thì không chen vào; đơn Max thì đã chọn Max rồi, đơn khoá học là món khác.
    if (order.status !== "PENDING" || order.tier === "MAX" || order.tier === "COURSE") return null;
    return { mode: "secondary", upgrade, until };
  }
  // Đến để mua khoá học: không chen lời mời Max vào.
  if (requested && coursesFor(status).some((course) => course.code === requested)) return null;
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

// maxQuestions: số câu chỉ có ở Max để mời; người mua sớm đã đọc được các câu này nên trang truyền 0.
const copy = {
  vi: {
    title: (months: number, pay: string) => `Lên Pro Max ${months} tháng, ${pay}`,
    why: (until: string, extra: number, hasCourse: boolean) => `Bạn còn Pro tới ${until}. Lên Pro Max: phần Pro còn lại tạm dừng, chạy tiếp khi Max hết; mở thêm ${extra > 0 ? `${extra} câu thực chiến senior, ` : ""}Review PR và lab sự cố${hasCourse ? ", gồm luôn mọi khoá học thực chiến" : ""}.`,
    action: "Lên Pro Max",
    switchAction: "Đổi sang Pro Max",
    compact: (months: number, pay: string) => `Hoặc lên Pro Max ${months} tháng, ${pay}.`,
    renewal: (until: string) => `Gia hạn Pro (cộng nối tiếp sau ${until})`,
  },
  en: {
    title: (months: number, pay: string) => `Move up to Pro Max for ${months} ${months === 1 ? "month" : "months"}, ${pay}`,
    why: (until: string, extra: number, hasCourse: boolean) => `You have Pro until ${until}. With Pro Max the rest of your Pro pauses and resumes when Max ends, and you also get ${extra > 0 ? `${extra} hands-on senior questions, ` : ""}Review PR and incident labs${hasCourse ? ", with every hands-on course included" : ""}.`,
    action: "Move up to Pro Max",
    switchAction: "Switch to Pro Max",
    compact: (months: number, pay: string) => `Or move up to Pro Max for ${months} ${months === 1 ? "month" : "months"}, ${pay}.`,
    renewal: (until: string) => `Renew Pro (added after ${until})`,
  },
};

export function maxSteerCopy(locale: Locale, steer: MaxSteer, pay: number, maxQuestions = 0) {
  const text = copy[locale];
  const until = formatProLastDay(locale, steer.until);
  const months = steer.upgrade.plan.months;
  return {
    title: text.title(months, formatVnd(pay)),
    compact: text.compact(months, formatVnd(pay)),
    why: text.why(until, maxQuestions, includesCourse(steer.upgrade.plan)),
    action: text.action,
    switchAction: text.switchAction,
    renewal: text.renewal(until),
  };
}
