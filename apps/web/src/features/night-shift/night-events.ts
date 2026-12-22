// Đếm khách bắt đầu (quyết PR đầu tiên) / hết ca / bấm chia sẻ, cùng endpoint và giới hạn với bài thử nhanh (POST
// /api/funnel/guest). API lọc bot, khử trùng theo ngày, bỏ qua người đã đăng nhập. Không gửi điểm. Lỗi thì chỉ mất một lượt đếm.
type NightEvent = "night_shift_started" | "night_shift_finished" | "night_shift_shared";

const sent = new Set<NightEvent>();

export function reportNight(event: NightEvent) {
  if (sent.has(event)) return;
  sent.add(event);
  fetch("/api/funnel/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, detail: "" }), keepalive: true }).catch(() => undefined);
}
