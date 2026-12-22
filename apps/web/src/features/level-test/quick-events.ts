import type { QuickLevel } from "./quick";

// Đếm khách bắt đầu / làm xong / chia sẻ bài thử nhanh (POST /api/funnel/guest). API lọc bot, giới hạn theo địa chỉ, khử trùng
// theo ngày và bỏ qua người đã đăng nhập. Không gửi điểm hay câu trả lời. Lỗi thì chỉ mất một lượt đếm.
type QuickEvent = "quick_test_started" | "quick_test_finished" | "quick_test_shared";

const sent = new Set<QuickEvent>();

export function reportQuick(event: QuickEvent, detail: QuickLevel | "" = "") {
  if (sent.has(event)) return;
  sent.add(event);
  fetch("/api/funnel/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, detail }), keepalive: true }).catch(() => undefined);
}
