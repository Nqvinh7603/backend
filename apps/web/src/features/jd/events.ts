import { reportFunnel } from "@/features/activation/funnel";
import type { TargetLevel } from "@/features/plan/plan";

// Đếm lịch được tạo / lưu / chia sẻ. Chỉ gửi tên bước và cấp độ, không bao giờ gửi chữ nào của JD. Khách gửi vào endpoint khách
// (API lọc bot, khử trùng theo ngày); lỗi mạng thì chỉ mất một lượt đếm.
type JdEvent = "jd_read" | "jd_saved" | "jd_shared";

const sent = new Set<JdEvent>();

export function reportJd(event: JdEvent, isMember: boolean, detail: TargetLevel | "" = "") {
  if (isMember) return reportFunnel(event, detail, { keepalive: true });
  if (sent.has(event)) return;
  sent.add(event);
  fetch("/api/funnel/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, detail }), keepalive: true }).catch(() => undefined);
}
