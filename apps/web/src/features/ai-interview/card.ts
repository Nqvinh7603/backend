import type { Status } from "./model";

// "Thử AI chấm câu này" trên trang câu hỏi (13/12/2026): khung hiện gì cho người xem này. Phần thuần, có test (card.test.ts).
// - guest: khách (bản xem trước) — mời đăng nhập, quay lại đúng câu; chỉ khi AI chấm đã ra mắt cho thành viên.
// - ready: gõ và gửi; proQuestion: thành viên Free gặp câu Pro (API trả 403) — mời Pro thay cho ô gõ; exhausted: hết lượt hôm nay.
// - hidden: cờ chưa mở cho người xem, AI tạm dừng / chưa cài, hoặc không đọc được trạng thái. loading: giữ chỗ (không xô trang).
export type CardState = "loading" | "hidden" | "guest" | "ready" | "proQuestion" | "exhausted";

export type CardInput = {
  // Trang khách (bản xem trước) hay trang thành viên.
  variant: "guest" | "member";
  // Trang khách: AI chấm đã ra mắt cho mọi thành viên chưa (/api/features/launched); undefined = đang hỏi.
  launchedForMembers?: boolean;
  isLoading: boolean;
  isSignedIn: boolean;
  // Cờ ai_interview của phiên (/api/me features.aiInterview).
  flagOn: boolean;
  status: Status | null;
  statusFailed: boolean;
  access: "free" | "pro" | "pro_only";
};

export function cardState(input: CardInput): CardState {
  if (input.variant === "guest") {
    if (input.launchedForMembers === undefined) return "loading";
    return input.launchedForMembers ? "guest" : "hidden";
  }
  if (input.isLoading) return "loading";
  if (!input.isSignedIn) return "guest";
  if (!input.flagOn || input.statusFailed) return "hidden";
  const status = input.status;
  if (!status) return "loading";
  if (!status.configured || status.paused) return "hidden";
  if (status.tier === "FREE" && input.access !== "free") return "proQuestion";
  if (answersLeft(status) === 0) return "exhausted";
  return "ready";
}

export function answersLeft(status: Status): number {
  return Math.max(0, status.answersLimit - status.answersUsed);
}

// Nút "Xem gói" của khung: Free → Pro, Pro → Max; Max hết lượt thì chỉ báo mai quay lại.
export function hasUpsell(state: CardState, tier: Status["tier"] | undefined): boolean {
  if (state === "proQuestion") return true;
  return state === "exhausted" && tier !== "MAX";
}
