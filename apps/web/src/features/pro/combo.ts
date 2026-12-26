// Combo Pro 3 tháng + trọn bộ sổ tay so với mua rời hai món theo giá đang bán. Giá combo cố định, còn Pro 3 tháng có lúc giảm sâu
// (59.000đ tới hết 27/12/2026): khi đó mua rời rẻ hơn, trang phải nói đúng như vậy thay vì "Tiết kiệm 29k". Hàm thuần.
import type { Locale } from "@/lib/i18n";
import { formatVnd, type ProCombo, type ProPlan } from "./types";
import { planPrice, type VoucherQuote } from "./voucher";

const PRO_PART = "PRO_3M";

// savingVnd > 0: combo rẻ hơn; < 0: mua rời rẻ hơn; 0: bằng nhau.
export type ComboDeal = { separateVnd: number; savingVnd: number };

// plans, quote (trang thanh toán): mã đang nhập có thể đưa Pro 3 tháng xuống thấp hơn giá tự áp; đơn thật lấy giá thấp hơn.
// API chưa có separateProVnd thì phần Pro trong separateVnd là giá thường. null: không biết giá mua rời.
export function comboDeal(combo: ProCombo, plans: ProPlan[] = [], quote?: VoucherQuote | null): ComboDeal | null {
  if (combo.separateVnd == null) return null;
  const plan = plans.find((item) => item.code === PRO_PART);
  const proVnd = combo.separateProVnd ?? plan?.priceVnd;
  const saved = plan && proVnd != null ? Math.max(0, proVnd - planPrice(plan, quote).price) : 0;
  const separateVnd = combo.separateVnd - saved;
  return { separateVnd, savingVnd: separateVnd - combo.priceVnd };
}

const apart = {
  vi: (price: string, less: string) => `Hôm nay mua rời chỉ ${price}, rẻ hơn ${less}.`,
  en: (price: string, less: string) => `Today the two cost ${price} bought separately, ${less} less.`,
};

// Dòng thay cho nhãn tiết kiệm khi mua rời rẻ hơn.
export const apartLine = (deal: ComboDeal | null, locale: Locale) => (deal && deal.savingVnd < 0 ? apart[locale](formatVnd(deal.separateVnd), formatVnd(-deal.savingVnd)) : null);
