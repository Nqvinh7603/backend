// Thẻ "Lên Pro Max" ở Hôm nay cho người đang có Pro trả phí (16/12/2026, chủ dự án: kéo doanh thu từ người đang dùng). Phần
// thuần, có test: chọn gói Max để mời và câu chữ. Số tiền lấy thẳng từ GET /api/pro/status (plans[].credit do server tính:
// Pro trả phí còn lại quy ra tiền, trừ vào giá Max sau ưu đãi), không tự tính ở trình duyệt.
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { formatVnd, type MaxCredit, type ProPlan, type ProStatus } from "./types";

export type MaxUpgrade = { plan: ProPlan; credit: MaxCredit };

// Mời khi: thấy được Max, chưa có Max đang chạy, có một gói Max mà server tính ra phần Pro trả phí được trừ (credit) và số
// phải trả thật sự thấp hơn giá Max. Ưu tiên Max 3 tháng (gói bán chính), không có thì gói Max đầu tiên có credit.
export function pickMaxUpgrade(status: ProStatus | null): MaxUpgrade | null {
  if (!status?.maxVisible || status.max) return null;
  const candidates = status.plans.filter((plan): plan is ProPlan & { credit: MaxCredit } => plan.tier === "MAX" && Boolean(plan.credit) && plan.credit!.usedVnd > 0 && plan.credit!.payVnd < plan.credit!.priceVnd);
  const plan = candidates.find((item) => item.months === 3) ?? candidates[0];
  return plan ? { plan, credit: plan.credit } : null;
}

// Khoá "đã đóng" của thẻ: theo gói và giá phải trả, nên khi Pro còn lại đổi (số tiền đổi) hay ưu đãi ra mắt hết thì thẻ hiện lại.
export function maxUpgradeKey(upgrade: MaxUpgrade): string {
  return `max-upgrade:${upgrade.plan.code}:${upgrade.credit.payVnd}`;
}

const copy = {
  vi: {
    title: (months: number, pay: string) => `Lên Pro Max ${months} tháng, chỉ trả ${pay}`,
    body: (days: number, value: string, price: string, until: string | null) => `${days} ngày Pro bạn đã trả (trị giá ${value}) được trừ thẳng vào giá Max ${price}${until ? `, giá ra mắt tới ${until}` : ""}. Max có mọi thứ của Pro, cộng mọi bài Review PR, mọi lab xử lý sự cố và huy hiệu kỹ năng trên hồ sơ.`,
    action: "Xem Pro Max",
    dismiss: "Ẩn lời mời này",
  },
  en: {
    title: (months: number, pay: string) => `Move up to Pro Max for ${months} months, pay only ${pay}`,
    body: (days: number, value: string, price: string, until: string | null) => `The ${days} days of paid Pro you have left (worth ${value}) come straight off the Max price of ${price}${until ? `, launch price until ${until}` : ""}. Max has everything in Pro, plus every Review PR exercise, every incident lab and skill badges on your profile.`,
    action: "See Pro Max",
    dismiss: "Hide this",
  },
};

export function maxUpgradeCopy(locale: Locale, upgrade: MaxUpgrade) {
  const text = copy[locale];
  const { plan, credit } = upgrade;
  const endsAt = plan.maxDiscount?.kind === "launch" ? plan.maxDiscount.endsAt : null;
  const until = endsAt ? formatProLastDay(locale, endsAt, { day: "2-digit", month: "2-digit" }) : null;
  return {
    title: text.title(plan.months, formatVnd(credit.payVnd)),
    body: text.body(credit.days, formatVnd(credit.valueVnd), formatVnd(credit.priceVnd), until),
    action: text.action,
    dismiss: text.dismiss,
    href: `/me/pro/?plan=${encodeURIComponent(plan.code)}`,
  };
}
