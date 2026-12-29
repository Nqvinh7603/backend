// Thẻ "Lên Pro Max" ở Hôm nay cho người đang có Pro trả phí (16/12/2026, chủ dự án: kéo doanh thu từ người đang dùng). Phần
// thuần, có test: chọn gói Max để mời và câu chữ. Từ 22/12/2026 không trừ tiền Pro vào giá: Pro còn lại tạm dừng khi Max chạy
// (plans[].keep do server tính), giá là giá Max đang bán.
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import type { DealPlan } from "./auto-deal";
import { includesCourse } from "./course-offer";
import { bestDeal } from "./tier-picker";
import { effectivePrice, formatVnd, isMaxPlan, type ProStatus } from "./types";
import { percentOff } from "./voucher";

export type MaxUpgrade = { plan: DealPlan; payVnd: number };

const ownDiscount = (plan: DealPlan) => {
  const { price, regular } = effectivePrice(plan);
  return percentOff(price, regular);
};

// Mời khi: thấy được Max, chưa có Max đang chạy, đang có Pro trả phí có ngày hết. Gói mời: gói Max đang giảm sâu nhất (24/12/2026: Max
// 1 tháng tự giảm còn 49.000đ mà thẻ vẫn mời Max 3 tháng 249.000đ, 12 lượt xem không ai bấm mua), không gói nào giảm thì Max 3 tháng,
// không có nữa thì gói Max đầu tiên. discount: phần trăm giảm theo báo giá của trang thanh toán; thiếu thì tính từ chính các gói.
export function pickMaxUpgrade(status: (Omit<ProStatus, "plans"> & { plans: DealPlan[] }) | null, discount: (plan: DealPlan) => number = ownDiscount): MaxUpgrade | null {
  if (!status?.maxVisible || status.max || status.lifetime) return null;
  if (status.entitlement?.source !== "PAYMENT" || !status.entitlement.expiresAt) return null;
  const candidates = status.plans.filter(isMaxPlan);
  const plan = bestDeal(candidates, discount) ?? candidates.find((item) => item.months === 3) ?? candidates[0];
  return plan ? { plan, payVnd: effectivePrice(plan).price } : null;
}

// Khoá "đã đóng" của thẻ: theo gói và giá, nên khi giá đổi (ưu đãi mới, ưu đãi hết) thì thẻ hiện lại.
export function maxUpgradeKey(upgrade: MaxUpgrade): string {
  return `max-upgrade:${upgrade.plan.code}:${upgrade.payVnd}`;
}

const copy = {
  vi: {
    title: (months: number, pay: string) => `Lên Pro Max ${months} tháng, ${pay}`,
    keep: (days: number) => `${days} ngày Pro còn lại của bạn tạm dừng và chạy tiếp khi Max hết. `,
    body: "Max có mọi thứ của Pro, cộng mọi bài Review PR và mọi lab xử lý sự cố.",
    course: " Gói này gồm luôn khoá Tự viết một ví điện tử trong lúc Max còn hạn.",
    until: (day: string) => ` Giá ra mắt tới ${day}.`,
    dealUntil: (day: string, regular: string) => ` Giá ưu đãi tới ${day}, giá thường ${regular}.`,
    action: "Xem Pro Max",
    dismiss: "Ẩn lời mời này",
  },
  en: {
    title: (months: number, pay: string) => `Move up to Pro Max for ${months} ${months === 1 ? "month" : "months"}, ${pay}`,
    keep: (days: number) => `Your remaining ${days === 1 ? "1 day" : `${days} days`} of Pro pause and resume when Max ends. `,
    body: "Max has everything in Pro, plus every Review PR exercise and every incident lab.",
    course: " This plan also opens the e-wallet course while Max runs.",
    until: (day: string) => ` Launch price until ${day}.`,
    dealUntil: (day: string, regular: string) => ` Deal price until ${day}, regular price ${regular}.`,
    action: "See Pro Max",
    dismiss: "Hide this",
  },
};

export function maxUpgradeCopy(locale: Locale, upgrade: MaxUpgrade) {
  const text = copy[locale];
  const { plan, payVnd } = upgrade;
  const day = (iso: string) => formatProLastDay(locale, iso, { day: "2-digit", month: "2-digit" });
  const launchEnd = plan.maxDiscount?.kind === "launch" && plan.maxDiscount.priceVnd === payVnd ? plan.maxDiscount.endsAt : null;
  const until = plan.deal?.endsAt && plan.deal.priceVnd === payVnd ? text.dealUntil(day(plan.deal.endsAt), formatVnd(plan.priceVnd)) : launchEnd ? text.until(day(launchEnd)) : "";
  const keepDays = plan.keep && !plan.keep.lifetime ? plan.keep.days : 0;
  return {
    title: text.title(plan.months, formatVnd(payVnd)),
    body: `${keepDays > 0 ? text.keep(keepDays) : ""}${text.body}${includesCourse(plan) ? text.course : ""}${until}`,
    action: text.action,
    dismiss: text.dismiss,
    href: `/me/pro/?plan=${encodeURIComponent(plan.code)}`,
  };
}
