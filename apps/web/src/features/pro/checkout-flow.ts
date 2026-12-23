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

// Màn "Pro đã mở": trang đã thấy một đơn mở, giờ đơn đó không còn mở (API xác nhận xong) và tài khoản có Pro.
// Chỉ có Pro thôi chưa đủ: người đang có Pro mở trang để gia hạn vẫn phải thấy QR.
export function isPaidNow(sawOpenOrder: boolean, status: Pick<ProStatus, "order" | "entitlement">) {
  return sawOpenOrder && !isOpenOrder(status.order) && !!status.entitlement;
}

// Tự tạo đơn (hiện QR ngay) khi: thanh toán đang mở, chưa có đơn mở, không phải quản trị (đơn thử thì bấm tay),
// chưa có Pro trọn đời, có gói để chọn, và mã giảm giá trên link (?voucher=) đã kiểm xong. API giữ một đơn mở mỗi người,
// cùng gói thì trả lại đơn cũ (idempotent). Chờ mã (08/12/2026): trước đây trang tạo đơn giá thường rồi vài trăm mili giây
// sau thay bằng đơn có mã, mỗi lượt vào từ link Threads để lại một đơn "Đã huỷ" (replaced) trong bảng quản trị.
// Pro trọn đời: không mua thêm gói Pro, nhưng gói Max (chạy trên Pro) vẫn tự tạo đơn như thường.
// Khoá học cũng vậy, khi link ?plan= gọi đúng khoá học.
// Đang có Pro (hay Max) còn hạn, vào không có link ?plan=: không tự tạo đơn (11/12/2026: trả xong 39k, trang tải lại tự tạo
// thêm đơn giá thường, bảng quản trị đầy đơn "chưa trả" ảo). Trang hiện gói đang chọn, hạn mới và nút tạo mã (payView
// "ready"); trước 22/12/2026 chỗ đó là khung chờ mãi không xong. Gói nào đang chọn cũng vậy, kể cả Max.
export function hasActivePro(entitlement: ProStatus["entitlement"], now = Date.now()) {
  return !!entitlement && (!entitlement.expiresAt || Date.parse(entitlement.expiresAt) > now);
}

// Người đang có Pro còn hạn tự bấm nút tạo mã (gia hạn hay lên Max), trừ khi link ?plan= đã chọn gói hộ hoặc có Pro trọn đời
// (chỉ mua được Max).
export function needsManualCreate(status: Partial<Pick<ProStatus, "entitlement" | "lifetime">>, requested: boolean, now = Date.now(), fromGift = false) {
  // Vào bằng link quà (?gift=, 22/12/2026): người ta tới nhận Pro miễn phí. Tự tạo đơn thì họ bị nhắc trả tiền và bảng đơn đầy đơn ảo.
  if (fromGift && !requested) return true;
  return hasActivePro(status.entitlement, now) && status.lifetime !== true && !requested;
}

// Khối "Quét mã và chuyển khoản" vẽ gì. loading chỉ khi trang đang (hoặc sắp) tự tạo đơn; mọi trường hợp khác không có đơn mở
// (gia hạn bấm tay, tạo đơn lỗi, đơn vừa huỷ) là ready: gói, giá, hạn mới và nút tạo mã, không bao giờ kẹt ở khung chờ.
export type PayView = "qr" | "expired" | "loading" | "ready";

export function payView({ hasOpenOrder, isExpired, willAutoCreate, hasTried, isBusy, hasError }: { hasOpenOrder: boolean; isExpired: boolean; willAutoCreate: boolean; hasTried: boolean; isBusy: boolean; hasError: boolean }): PayView {
  if (hasOpenOrder) return isExpired ? "expired" : "qr";
  return willAutoCreate && !hasError && (isBusy || !hasTried) ? "loading" : "ready";
}

export function shouldAutoCreate(status: Pick<ProStatus, "paymentsEnabled" | "bypass" | "lifetime" | "order" | "plans"> & Partial<Pick<ProStatus, "entitlement">>, plan: string | undefined, isVoucherPending = false, requested = false, now = Date.now(), fromGift = false) {
  const picked = status.plans.find((item) => item.code === plan);
  return !isVoucherPending && !needsManualCreate(status, requested, now, fromGift) && status.paymentsEnabled && !status.bypass && (status.lifetime !== true || picked?.tier === "MAX" || (requested && !!picked?.course)) && !isOpenOrder(status.order) && !!picked;
}

// Mã giảm giá hợp lệ thì đổi giá đơn đang chờ chuyển (API thay đơn). Chưa có đơn mở thì không tạo ở đây: lần tạo tự động
// (hoặc nút Tạo lại / Tạo mã) mang luôn mã, nên không có đơn giá thường bị thay ngay sau đó.
export const shouldRepriceForVoucher = (order?: ProOrder | null) => isOpenOrder(order) && order.status === "PENDING";

// Chi tiết sự kiện phễu chỉ nhận [a-z0-9_-]: mã gói viết thường (PRO_3M → pro_3m).
export const planDetail = (code: string) => code.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);

// Mili giây còn lại tới hạn đơn (không âm).
export function remainingMs(expiresAt: string, now: number) {
  const end = Date.parse(expiresAt);
  return Number.isFinite(end) ? Math.max(0, end - now) : 0;
}

// Nút "Tôi đã chuyển khoản" khoá 30 giây đầu sau khi QR hiện (08/12/2026: một người bấm sau 15 giây mà chưa chuyển).
export const CLAIM_DELAY_MS = 30_000;

// Mili giây còn phải chờ trước khi bấm được "Tôi đã chuyển khoản". Mốc là lúc QR hiện: lấy cái sớm hơn giữa createdAt
// của đơn (giờ server) và lúc trang này thấy QR (giờ máy), nên mở lại trang cho đơn cũ là bấm được ngay, còn đồng hồ máy
// chậm hơn server cũng không bắt chờ quá 30 giây. Không lưu gì: tính lại từ dữ liệu sẵn có mỗi giây.
export function claimWaitMs(createdAt: string | undefined, shownAt: number, now: number, delay = CLAIM_DELAY_MS) {
  const created = createdAt ? Date.parse(createdAt) : Number.NaN;
  const start = Number.isFinite(created) ? Math.min(created, shownAt) : shownAt;
  return Math.min(delay, Math.max(0, start + delay - now));
}

// Số giây trên gợi ý, làm tròn lên (còn 0,2 giây vẫn ghi 1).
export const waitSeconds = (ms: number) => Math.ceil(Math.max(0, ms) / 1000);

// 86_399_000 → "23:59:59"; dưới một giờ vẫn giữ "00:" cho khỏi nhảy bề ngang.
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

// Hạn Pro sau khi mua gói này (dòng "Pro hiện tới X → sau khi mua tới Y"): nối tiếp từ hạn hiện tại nếu còn, không thì
// từ bây giờ, cộng tháng (lịch) hoặc ngày của gói, như API (EntitlementService.grantPayment). Chỉ để hiện, không quyết gì.
export function proEndAfter(currentEnd: string | null | undefined, now: number, months: number, days = 0): string {
  const current = currentEnd ? Date.parse(currentEnd) : Number.NaN;
  const start = new Date(Number.isFinite(current) && current > now ? current : now);
  if (days > 0) start.setUTCDate(start.getUTCDate() + days);
  else start.setUTCMonth(start.getUTCMonth() + months);
  return start.toISOString();
}
