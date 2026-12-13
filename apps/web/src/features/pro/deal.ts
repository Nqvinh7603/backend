import type { Locale } from "@/lib/i18n";
import type { ProPlan } from "./types";

// Thời gian còn lại của một ưu đãi có giờ kết thúc thật (ưu đãi cuối năm, ưu đãi riêng sau khi Pro dùng thử hết hạn):
// "3 ngày 04:12:09", dưới một ngày chỉ "04:12:09" (giờ luôn 2 chữ số cho khỏi nhảy bề ngang). Hết giờ = "00:00:00".
export function dealLeft(ms: number, locale: Locale) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  const days = Math.floor(total / 86_400);
  const clock = `${pad(Math.floor((total % 86_400) / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  if (days === 0) return clock;
  return locale === "vi" ? `${days} ngày ${clock}` : `${days}d ${clock}`;
}

// Ưu đãi không giới hạn suất của gói (API gửi limited = false, kèm until): hiện đồng hồ đếm ngược thay vì "còn N suất".
// API cũ không có limited: coi như có suất như trước.
export function timedPromoUntil(plan: Pick<ProPlan, "promo">): string | null {
  const promo = plan.promo;
  return promo && promo.limited === false && promo.until ? promo.until : null;
}
