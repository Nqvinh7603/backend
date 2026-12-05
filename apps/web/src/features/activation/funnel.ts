"use client";

import { api } from "@/features/api/client";

// Sự kiện phễu do trình duyệt báo (API chỉ nhận bốn loại này, mỗi người / loại / chi tiết / ngày đếm một lần).
// Báo là phụ: lỗi mạng, chưa đăng nhập hay API cũ (404) đều bỏ qua. Trong một trang chỉ gửi một lần mỗi khoá.
export type BrowserFunnelEvent = "upsell_shown" | "checkout_opened" | "challenge_viewed" | "ranking_viewed";

const sent = new Set<string>();

export function reportFunnel(event: BrowserFunnelEvent, detail = "") {
  const key = `${event}:${detail}`;
  if (sent.has(key)) return;
  sent.add(key);
  api<void>("/funnel/events", { method: "POST", body: { event, detail } }).catch(() => undefined);
}
