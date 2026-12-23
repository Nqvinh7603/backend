"use client";

import { api } from "@/features/api/client";

// Sự kiện phễu do trình duyệt báo (API chỉ nhận các loại này, mỗi người / loại / chi tiết / ngày đếm một lần).
// Bốn bước checkout_* (07/12/2026) cho thấy người mua rơi ở đâu trên trang thanh toán một màn.
// Báo là phụ: lỗi mạng, chưa đăng nhập hay API cũ (404) đều bỏ qua. Trong một trang chỉ gửi một lần mỗi khoá.
// activation_started / activation_completed: buổi học đầu sau đăng ký (/welcome/session/, 07/12/2026).
// Bấm link Discord (community_clicked) không báo từ đây: link đi qua /api/go/discord, API tự đếm (cả khách).
// first_card_learned (bước 2 của bước làm quen, chi tiết remembered | again) và starter_mail_clicked (mở link email
// Ngày 1 / Ngày 3, chi tiết day1 | day3): 09/12/2026. upsell_shown không báo từ đây nữa: POST /api/upsell (upsell-slot.ts).
// ai_card_viewed / ai_card_submitted (chi tiết free | pro | max) / ai_card_upsell_clicked (quota | question | follow_up):
// khung "Thử AI chấm câu này" ở trang câu hỏi, 13/12/2026. checkout_fallback_shown / checkout_fallback_clicked (chi tiết
// = mã gói viết thường): gợi ý gói rẻ hơn ở bước QR của đơn từ 99k, 20/12/2026. checkout_max_steer_shown /
// checkout_max_steer_clicked (chi tiết primary | secondary): mời Pro Max cho người có Pro trả phí còn hơn 30 ngày, 21/12/2026.
// jd_read (chi tiết = cấp độ) / jd_saved / jd_shared: trang "Dán JD, ra lịch ôn" (features/jd/events.ts), 23/12/2026.
// mentor_viewed / mentor_sent: trang Mentor 1:1 (features/mentor/events.ts), 23/12/2026.
export type BrowserFunnelEvent = "checkout_opened" | "challenge_viewed" | "ranking_viewed" | "checkout_plan_selected" | "checkout_qr_shown" | "checkout_copied" | "checkout_left" | "checkout_exit_reason" | "checkout_fallback_shown" | "checkout_fallback_clicked" | "checkout_max_steer_shown" | "checkout_max_steer_clicked" | "activation_started" | "activation_completed" | "first_card_learned" | "starter_mail_clicked" | "ai_card_viewed" | "ai_card_submitted" | "ai_card_upsell_clicked" | "jd_read" | "jd_saved" | "jd_shared" | "mentor_viewed" | "mentor_sent";

const sent = new Set<string>();

export function reportFunnel(event: BrowserFunnelEvent, detail = "", options: { keepalive?: boolean } = {}) {
  const key = `${event}:${detail}`;
  if (sent.has(key)) return;
  sent.add(key);
  api<void>("/funnel/events", { method: "POST", body: { event, detail }, keepalive: options.keepalive }).catch(() => undefined);
}
