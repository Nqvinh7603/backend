import { featureAccess, type FeatureAccess, type FeatureLaunch } from "@/features/access/feature-gate";
import type { EffectiveSession } from "@/features/access/view-as";

// Cổng của Sổ tay (09/12/2026). Hai tầng, cả hai quyết ở proxy (server), không ở trình duyệt:
//  1. Ra mắt: cờ notebook (bảng feature_flag, đổi ở /admin/access; NOTEBOOK_PUBLIC=true ghim mở). API trả cờ trong
//     /api/auth/session (proxy) và /api/me (menu). Khách không có phiên nên dựa vào cờ ra mắt chung (GET /api/features/launched):
//     mở cho Mọi người thì khách xem mục lục (giá) và bản xem trước; mở cho Thành viên thì khách đi đăng nhập; chưa ra mắt: 404.
//  2. Quyền đọc từng cuốn (mua trọn đời, bán riêng từng cuốn hoặc cả bộ; Pro KHÔNG gồm sổ tay): hasNotebook() trên kết quả
//     GET /api/notebooks/entitlements (API ở nhánh feat/notebook-purchase, phải merge trước nhánh này). Chưa có quyền thì
//     proxy viết lại ngầm sang bản xem trước /notebooks/<id>/preview/ (trang tĩnh chỉ chứa phần mở + tiêu đề khối khoá).
// Mua vẫn cần đăng nhập: nút mua (buy-button.tsx) đưa khách đi đăng nhập rồi quay lại trang đang xem.
// TODO(notebook-seo): trang vẫn noindex; muốn lập chỉ mục thì bỏ robots noindex ở trang, thêm mục lục + bản xem trước vào sitemap.
export const NOTEBOOK_PATH = "/notebooks";
export const NOTEBOOK_PREVIEW_SEGMENT = "preview";
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

// path đã qua normalizeGatePath (không còn /en, /vi, đuôi .rsc, chữ hoa…).
export function isNotebookPath(path: string) {
  return path === NOTEBOOK_PATH || path.startsWith(`${NOTEBOOK_PATH}/`);
}

//   open         phiên hợp lệ có cờ notebook; khách khi đã ra mắt cho Mọi người; "xem với vai trò" khi đã ra mắt
//   sign_in      khách (hay phiên hết hạn) khi chỉ mới ra mắt cho Thành viên: đi đăng nhập
//   unavailable  không kiểm được phiên / cờ ra mắt (API chậm / lỗi): 503, không đoán
//   not_found    mọi trường hợp còn lại
export type NotebookAccess = FeatureAccess;

// launch: cờ ra mắt chung (features/access/feature-gate.ts), chỉ dùng khi không có phiên thật.
export function notebookAccess(session: EffectiveSession | null, launch: FeatureLaunch | null = "closed"): NotebookAccess {
  return featureAccess(session, session?.notebook === true, launch, { guestsBrowse: true });
}

// /notebooks/export/: công cụ xuất ảnh vẽ bản ĐẦY ĐỦ mọi trang (scripts/export-notebook.mjs), nên chỉ cho quản trị thật
// (bypass, không "xem với vai trò") có cờ notebook; mọi người khác 404, kể cả khi Sổ tay đã ra mắt.
export function isNotebookExportPath(path: string) {
  return path === `${NOTEBOOK_PATH}/export`;
}

export function notebookExportAccess(session: EffectiveSession | null): "open" | "unavailable" | "not_found" {
  if (session?.state === "unavailable") return "unavailable";
  return session?.state === "valid" && session.bypass === true && session.notebook === true && !session.viewAs ? "open" : "not_found";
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
export function canSeeNotebook(user: { features?: { notebook?: boolean } } | null | undefined) {
  return user?.features?.notebook === true;
}
