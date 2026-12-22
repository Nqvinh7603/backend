// Thẻ "Lên Pro Max" ở Hôm nay cho người đang có Pro trả phí (16/12/2026, chủ dự án: kéo doanh thu từ người đang dùng). Phần
// thuần, có test: chọn gói Max để mời và câu chữ. Từ 22/12/2026 không trừ tiền Pro vào giá: Pro còn lại tạm dừng khi Max chạy
// (plans[].keep do server tính), giá là giá Max đang bán.
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { effectivePrice, formatVnd, isMaxPlan, type ProPlan, type ProStatus } from "./types";

export type MaxUpgrade = { plan: ProPlan; payVnd: number };

// Mời khi: thấy được Max, chưa có Max đang chạy, đang có Pro trả phí có ngày hết. Ưu tiên Max 3 tháng (gói bán chính), không có
// thì gói Max đầu tiên.
export function pickMaxUpgrade(status: ProStatus | null): MaxUpgrade | null {
  if (!status?.maxVisible || status.max || status.lifetime) return null;
  if (status.entitlement?.source !== "PAYMENT" || !status.entitlement.expiresAt) return null;
  const candidates = status.plans.filter(isMaxPlan);
  const plan = candidates.find((item) => item.months === 3) ?? candidates[0];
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
    body: "Max có mọi thứ của Pro, cộng mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ.",
    until: (day: string) => ` Giá ra mắt tới ${day}.`,
    action: "Xem Pro Max",
    dismiss: "Ẩn lời mời này",
  },
  en: {
    title: (months: number, pay: string) => `Move up to Pro Max for ${months} ${months === 1 ? "month" : "months"}, ${pay}`,
    keep: (days: number) => `Your remaining ${days === 1 ? "1 day" : `${days} days`} of Pro pause and resume when Max ends. `,
    body: "Max has everything in Pro, plus every Review PR exercise, every incident lab and skill badges on your profile.",
    until: (day: string) => ` Launch price until ${day}.`,
    action: "See Pro Max",
    dismiss: "Hide this",
  },
};

export function maxUpgradeCopy(locale: Locale, upgrade: MaxUpgrade) {
  const text = copy[locale];
  const { plan, payVnd } = upgrade;
  const endsAt = plan.maxDiscount?.kind === "launch" ? plan.maxDiscount.endsAt : null;
  const keepDays = plan.keep && !plan.keep.lifetime ? plan.keep.days : 0;
  return {
    title: text.title(plan.months, formatVnd(payVnd)),
    body: `${keepDays > 0 ? text.keep(keepDays) : ""}${text.body}${endsAt ? text.until(formatProLastDay(locale, endsAt, { day: "2-digit", month: "2-digit" })) : ""}`,
    action: text.action,
    dismiss: text.dismiss,
    href: `/me/pro/?plan=${encodeURIComponent(plan.code)}`,
  };
}
