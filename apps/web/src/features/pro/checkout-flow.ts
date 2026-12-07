import type { ProOrder, ProStatus } from "./types";

// Logic thuần của trang thanh toán một màn (07/12/2026): khi nào tự tạo đơn, đếm ngược hiệu lực mã, bước khách đang đứng
// (để báo checkout_left đúng chỗ rơi). Không gọi mạng, không đọc đồng hồ ngầm: now luôn là tham số.

// Bước xa nhất người mua đã tới trên trang: chọn gói → thấy QR → đã chép một trường → đã báo chuyển khoản.
export type CheckoutStage = "plan" | "qr" | "copied" | "claimed";

const STAGES: CheckoutStage[] = ["plan", "qr", "copied", "claimed"];

// Chỉ tiến, không lùi: chép xong rồi đổi gói (QR mới) vẫn tính là "copied".
export function furtherStage(current: CheckoutStage, next: CheckoutStage): CheckoutStage {
  return STAGES.indexOf(next) > STAGES.indexOf(current) ? next : current;
}

export const isOpenOrder = (order?: ProOrder | null): order is ProOrder => !!order && (order.status === "PENDING" || order.status === "PAID_CLAIMED");

// Tự tạo đơn (hiện QR ngay) khi: thanh toán đang mở, chưa có đơn mở, không phải quản trị (đơn thử thì bấm tay),
// chưa có Pro trọn đời, và có gói để chọn. API giữ một đơn mở mỗi người, cùng gói thì trả lại đơn cũ (idempotent).
export function shouldAutoCreate(status: Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans">, plan: string | undefined) {
  return status.paymentsEnabled && !status.bypass && status.lifetime !== true && !isOpenOrder(status.order) && !!plan && status.plans.some((item) => item.code === plan);
}

// Chi tiết sự kiện phễu chỉ nhận [a-z0-9_-]: mã gói viết thường (PRO_3M → pro_3m).
export const planDetail = (code: string) => code.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);

// Mili giây còn lại tới hạn đơn (không âm).
export function remainingMs(expiresAt: string, now: number) {
  const end = Date.parse(expiresAt);
  return Number.isFinite(end) ? Math.max(0, end - now) : 0;
}

// 86_399_000 → "23:59:59"; dưới một giờ vẫn giữ "00:" cho khỏi nhảy bề ngang.
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}
