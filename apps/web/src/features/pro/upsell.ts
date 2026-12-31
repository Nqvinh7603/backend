import { cartPath } from "@/features/cart/href";
import { effectivePrice, isDayPlan, isLifetime, type ProPlan, type ProStatus, type TrialAllowance, type TrialCount } from "./types";

// Lúc nào mời Pro và mời thế nào (05/12/2026, kế hoạch kích hoạt): thành viên chưa Pro có lượt dùng thử mỗi ngày (giờ Việt Nam),
// API đếm và chặn; ở đây chỉ chọn chữ và nút cho đúng tình huống. Không khoá thêm nội dung nào đang miễn phí.
//   pro        đã Pro / quản trị: không mời gì
//   guest      khách: "Đăng ký miễn phí để dùng thử Pro 3 lượt/ngày"
//   trial      thành viên còn lượt hôm nay: chỉ ghi "Còn N lượt dùng thử Pro hôm nay", nội dung vẫn mở
//   exhausted  thành viên đã hết lượt hôm nay (hoặc API cũ chưa có lượt thử): bảng mời Pro thay cho nội dung khoá
export type TrialKind = "answers" | "code" | "mock" | "posts";
export type UpsellState = { kind: "pro" } | { kind: "guest"; perDay: number } | { kind: "trial"; remaining: number; limit: number } | { kind: "exhausted"; limit: number; resetAt?: string | null };

export const DEFAULT_TRIAL_PER_DAY: Record<TrialKind, number> = { answers: 3, code: 3, mock: 1, posts: 3 };

// Số lượt mỗi ngày của tài khoản miễn phí cho một loại: số của API (/pro/plans) nếu có, không thì mặc định của API.
export function trialPerDay(kind: TrialKind, allowance?: TrialAllowance | null) {
  if (!allowance) return DEFAULT_TRIAL_PER_DAY[kind];
  const value = { answers: allowance.answersPerDay, code: allowance.codePerDay, mock: allowance.mocksPerDay, posts: allowance.postsPerDay }[kind];
  return Number.isFinite(value) && value >= 0 ? value : DEFAULT_TRIAL_PER_DAY[kind];
}

export function upsellState({ isSignedIn, status, kind, allowance }: { isSignedIn: boolean; status: ProStatus | null | undefined; kind: TrialKind; allowance?: TrialAllowance | null }): UpsellState {
  if (!isSignedIn) return { kind: "guest", perDay: trialPerDay(kind, allowance) };
  if (status && (status.tier === "PRO" || status.bypass)) return { kind: "pro" };
  const count: TrialCount | undefined = status?.trial?.[kind];
  if (!count) return { kind: "exhausted", limit: 0 };
  if (count.remaining > 0) return { kind: "trial", remaining: count.remaining, limit: count.limit };
  return { kind: "exhausted", limit: count.limit, resetAt: status?.trial?.resetAt };
}

// Gói để mở sẵn ở trang thanh toán: gói đang có ưu đãi (còn suất), không thì gói rẻ nhất theo tháng.
export function preferredPlan(plans: ProPlan[], now?: number): ProPlan | undefined {
  const promo = plans.find((plan) => effectivePrice(plan, now).isPromo);
  if (promo) return promo;
  // Gói trọn đời không có "giá mỗi tháng": chỉ chọn sẵn khi không còn gói có thời hạn nào.
  // Gói theo ngày cũng không có "giá mỗi tháng" (Pro 7 ngày là gói ôn gấp, không chọn sẵn).
  const timed = plans.filter((plan) => !isLifetime(plan) && !isDayPlan(plan));
  if (!timed.length) return plans[0];
  return [...timed].sort((a, b) => effectivePrice(a, now).price / a.months - effectivePrice(b, now).price / b.months)[0];
}

export function checkoutHref(plan: ProPlan | undefined) {
  return plan ? cartPath(plan.code) : "/me/pro/";
}

// Nhãn "Pro" trên thẻ / dòng của mục cần Pro (access pro hay pro_only): ẩn với người đã Pro hoặc quản trị (đọc được hết).
// Câu chỉ có ở Pro Max (max): nhãn "Pro Max", ẩn với người đọc được câu Max (Max, quản trị, người mua Pro trước 22/12/2026 đang có Pro).
export function showsProBadge(access: string | undefined | null, user: { tier?: string; bypass?: boolean; max?: boolean; maxQuestions?: boolean } | null | undefined, isMax = false) {
  if (!access || access === "free") return false;
  if (isMax) return !(user && (user.bypass || user.max || user.maxQuestions));
  return !(user && (user.tier === "PRO" || user.bypass));
}
