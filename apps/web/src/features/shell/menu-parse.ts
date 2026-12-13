import type { MenuApiItem } from "./nav";

// Thân GET /api/menu → danh sách mục hợp lệ; null khi lỗi hay rỗng (sidebar dùng menu tĩnh). Dùng cả ở server (server/menu.ts).
export function parseMenu(body: unknown): MenuApiItem[] | null {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const valid = items.filter((item): item is MenuApiItem => {
    const candidate = item as Partial<MenuApiItem> | null;
    return Boolean(candidate && typeof candidate.key === "string" && typeof candidate.path === "string" && (candidate.group === "main" || candidate.group === "mine"));
  });
  return valid.length > 0 ? valid : null;
}
