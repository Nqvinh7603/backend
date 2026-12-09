"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { MenuApiItem } from "./nav";

// Menu sidebar từ GET /api/menu (API lọc theo phiên, giữ bản đệm và xoá khi quản trị sửa). Một lần cho cả khung app;
// null = chưa có hoặc API lỗi, khi đó sidebar vẽ menu tĩnh (nav.ts). Màn /admin/access › Menu gọi reload() sau khi lưu
// để sidebar đổi ngay.
type MenuState = { items: MenuApiItem[] | null; reload: () => void };

const MenuContext = createContext<MenuState>({ items: null, reload: () => {} });

export function parseMenu(body: unknown): MenuApiItem[] | null {
  const items = (body as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return null;
  const valid = items.filter((item): item is MenuApiItem => {
    const candidate = item as Partial<MenuApiItem> | null;
    return Boolean(candidate && typeof candidate.key === "string" && typeof candidate.path === "string" && (candidate.group === "main" || candidate.group === "mine"));
  });
  return valid.length > 0 ? valid : null;
}

export function MenuProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [items, setItems] = useState<MenuApiItem[] | null>(null);

  useEffect(() => {
    let isCancelled = false;
    fetch("/api/menu", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((body) => {
        // Lỗi khi tải lại thì giữ menu đang có; lần đầu lỗi thì null (menu tĩnh).
        if (!isCancelled) setItems((current) => parseMenu(body) ?? current);
      });
    return () => {
      isCancelled = true;
    };
  }, [version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return <MenuContext value={{ items, reload }}>{children}</MenuContext>;
}

export function useMenu() {
  return useContext(MenuContext);
}
