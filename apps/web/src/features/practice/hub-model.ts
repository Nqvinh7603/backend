import type { ExerciseStatus } from "./filters";
import type { Difficulty } from "./types";

// Mô hình của đầu trang Bài tập (13/12/2026, chủ dự án: "bài tập là phần ăn tiền"): một thẻ cho mỗi loại bài (Viết code,
// Review PR, Sự cố production, AWS lab, Dự án) với số bài, tiến độ của thành viên, nhãn miễn phí / Pro và nút đi thẳng
// tới bài chưa xong; khối "bài tiếp theo" ở trên cùng lấy bài đang dở trước. Hàm thuần: test được cho khách, thành viên, Pro.
export type KindKey = "code" | "review-pr" | "incident-labs" | "aws-labs" | "project";
export type Viewer = "guest" | "member" | "pro";
export type HubAccess = "free" | "pro" | "pro_only";

// Xem trước của bài trong khối "bài tiếp theo": code thật (Main.java, câu SQL mẫu) hay vài dòng chữ của bài.
export type HubPreview = { file: string; lines: string[]; code: boolean };

export type HubItem = {
  slug: string;
  title: string;
  href: string;
  access: HubAccess;
  status: ExerciseStatus;
  track: string;
  difficulty?: Difficulty;
  minutes?: number;
  preview?: HubPreview;
};

// items null: đang tải (hay chưa biết người xem là ai): thẻ giữ chỗ, không đoán số.
export type KindInput = { key: KindKey; items: HubItem[] | null; failed?: boolean };

export type Tier = { kind: "free" } | { kind: "mixed"; free: number } | { kind: "pro" };
export type KindAction = "start" | "continue" | "review" | "unlock";

export type KindCard = {
  key: KindKey;
  total: number | null;
  // null với khách (không có tiến độ) và lúc đang tải.
  done: number | null;
  next: HubItem | null;
  action: KindAction;
  // null với Pro (mở hết, không cần nhãn) và lúc đang tải.
  tier: Tier | null;
  failed: boolean;
};

// Bài pro_only (AWS: bài Pro đang khoá) chỉ Pro mở được; bài pro thì thành viên vẫn mở trang (xem trước / lượt thử).
export function canOpen(item: Pick<HubItem, "access">, viewer: Viewer) {
  return viewer === "pro" || item.access !== "pro_only";
}

export function tierOf(items: Pick<HubItem, "access">[], viewer: Viewer): Tier | null {
  if (viewer === "pro" || !items.length) return null;
  const free = items.filter((item) => item.access === "free").length;
  if (free === items.length) return { kind: "free" };
  if (free === 0) return { kind: "pro" };
  return { kind: "mixed", free };
}

// Việc tiếp theo trong một loại: bài đang dở trước, rồi bài chưa làm đầu tiên (danh sách đã theo thứ tự dễ → khó).
export function nextOf(items: HubItem[], viewer: Viewer): HubItem | null {
  const open = items.filter((item) => canOpen(item, viewer));
  return open.find((item) => item.status === "attempted") ?? open.find((item) => item.status === "todo") ?? null;
}

export function kindCard({ key, items, failed = false }: KindInput, viewer: Viewer): KindCard {
  if (!items) return { key, total: null, done: null, next: null, action: "start", tier: null, failed };
  const next = nextOf(items, viewer);
  const done = viewer === "guest" ? null : items.filter((item) => item.status === "done").length;
  const lockedLeft = items.some((item) => item.status !== "done" && !canOpen(item, viewer));
  const action: KindAction = next ? ((done ?? 0) > 0 || next.status === "attempted" ? "continue" : "start") : lockedLeft ? "unlock" : "review";
  return { key, total: items.length, done, next, action, tier: tierOf(items, viewer), failed };
}

// Khối "bài tiếp theo": bài đang dở ở bất kỳ loại nào (theo thứ tự thẻ), không có thì bài mới của thẻ đầu còn việc.
export function heroNext(cards: KindCard[]): HubItem | null {
  return cards.find((card) => card.next?.status === "attempted")?.next ?? cards.find((card) => card.next)?.next ?? null;
}

export function overall(cards: KindCard[]): { done: number; total: number } | null {
  if (cards.some((card) => card.total === null || card.done === null)) return null;
  return cards.reduce((sum, card) => ({ done: sum.done + (card.done ?? 0), total: sum.total + (card.total ?? 0) }), { done: 0, total: 0 });
}

// Còn bài khoá với người xem (thành viên / khách): hiện lối "Mở bằng Pro".
export function lockedCount(inputs: KindInput[], viewer: Viewer) {
  if (viewer === "pro") return 0;
  return inputs.reduce((sum, input) => sum + (input.items?.filter((item) => item.access !== "free").length ?? 0), 0);
}

export const PRO_REF_PATH = "/pro/?ref=exercises";

// Dải mời Pro dưới các thẻ: số bài khoá thật của từng loại người xem đang thấy (theo thứ tự thẻ), bỏ loại không còn bài khoá.
export function lockedByKind(inputs: KindInput[], viewer: Viewer): { key: KindKey; count: number }[] {
  if (viewer === "pro") return [];
  return inputs.map((input) => ({ key: input.key, count: input.items?.filter((item) => item.access !== "free").length ?? 0 })).filter((entry) => entry.count > 0);
}

// Giá vào cửa của Pro cho dải mời (gói theo ngày, hiện là 7 ngày): lấy từ /api/pro/plans, không có thì không ghi giá.
export type EntryPrice = { priceVnd: number; days: number };
