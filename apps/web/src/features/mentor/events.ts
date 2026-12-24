import { reportFunnel } from "@/features/activation/funnel";

// Đếm người mở trang và người gửi đăng ký (Quản trị › Phễu). Chỉ gửi tên bước, không gửi chữ nào trong form. Khách gửi vào endpoint
// khách (API lọc bot, khử trùng theo ngày); lỗi mạng thì chỉ mất một lượt đếm.
type MentorEvent = "mentor_viewed" | "mentor_sent";

const sent = new Set<MentorEvent>();

export function reportMentor(event: MentorEvent, isMember: boolean) {
  if (isMember) return reportFunnel(event, "", { keepalive: true });
  if (sent.has(event)) return;
  sent.add(event);
  fetch("/api/funnel/guest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, detail: "" }), keepalive: true }).catch(() => undefined);
}
