import type { EffectiveSession } from "@/features/access/view-as";
import { reviewPrAccess, type ReviewPrAccess } from "@/features/review-pr/gate";

// Cổng của Sổ tay (09/12/2026). Hai tầng, cả hai quyết ở proxy (server), không ở trình duyệt:
//  1. Ra mắt: chưa ra mắt thì chỉ chủ site thấy /notebooks/** (như Review PR, features/review-pr/gate.ts). Dùng lại cờ chủ site
//     reviewPr mà API đã trả trong /api/auth/session và /api/me, để khỏi đổi API cho một bản nháp. Người khác nhận 404.
//  2. Quyền đọc từng cuốn (mua trọn đời, bán riêng từng cuốn hoặc cả bộ; Pro KHÔNG gồm sổ tay): hasNotebook() trên kết quả
//     GET /api/notebooks/entitlements (API ở nhánh feat/notebook-purchase, phải merge trước nhánh này). Chưa có quyền thì
//     proxy viết lại ngầm sang bản xem trước /notebooks/<id>/preview/ (trang tĩnh chỉ chứa phần mở + tiêu đề khối khoá).
// TODO(notebook-launch): API đã có công tắc app.notebook.public (NOTEBOOK_PUBLIC); khi mở bán, trả cờ đó trong /api/auth/session
// và /api/me rồi thay reviewPr ở notebookAccess / canSeeNotebook;
// bỏ "/notebooks" khỏi NOINDEX_PREFIXES, thêm mục lục + bản xem trước vào sitemap.
export const NOTEBOOK_PATH = "/notebooks";
export const NOTEBOOK_PREVIEW_SEGMENT = "preview";
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isNotebookPath(path: string) {
  return path === NOTEBOOK_PATH || path.startsWith(`${NOTEBOOK_PATH}/`);
}

export type NotebookAccess = ReviewPrAccess;

export function notebookAccess(session: EffectiveSession | null): NotebookAccess {
  return reviewPrAccess(session);
}

// Trang một cuốn: /notebooks/<id>/ (bản đầy đủ) hoặc /notebooks/<id>/preview/ (bản xem trước, ai qua cổng 1 cũng mở được).
export function notebookBookTarget(path: string): { id: string; isPreview: boolean } | null {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "notebooks" || !parts[1] || !ID.test(parts[1]) || parts[1] === "export") return null;
  if (parts.length === 2) return { id: parts[1], isPreview: false };
  if (parts.length === 3 && parts[2] === NOTEBOOK_PREVIEW_SEGMENT) return { id: parts[1], isPreview: true };
  return null;
}

// Quyền đọc trọn một cuốn (mua lẻ hoặc trọn bộ, vĩnh viễn; Pro / Max KHÔNG gồm sổ tay). Quyết trên server: proxy hỏi
// GET /api/notebooks/entitlements bằng cookie phiên (server/entitlements.ts) rồi gọi hàm này. Quản trị đang "xem với vai trò"
// không hỏi API (coi như chưa mua), như mọi cổng khác.
export type NotebookEntitlementState = { state: "ok"; notebooks: string[]; all: boolean } | { state: "none" } | { state: "unavailable" };

export function hasNotebook(entitlements: NotebookEntitlementState, notebookId: string): boolean {
  return entitlements.state === "ok" && (entitlements.all || entitlements.notebooks.includes(notebookId));
}

// Giao diện (menu, lối vào ở trang chủ đề Phỏng vấn): cùng cờ ra mắt với cổng ở proxy. Chỉ để vẽ, cổng thật ở proxy.
export function canSeeNotebook(user: { features?: { reviewPr?: boolean } } | null | undefined) {
  return user?.features?.reviewPr === true;
}
