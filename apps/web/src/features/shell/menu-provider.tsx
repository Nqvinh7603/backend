"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { MenuApiItem } from "./nav";
import { parseMenu } from "./menu-parse";

// Menu sidebar từ GET /api/menu (API lọc theo phiên, giữ bản đệm và xoá khi quản trị sửa). Một lần cho cả khung app;
// null = chưa có hoặc API lỗi, khi đó sidebar vẽ menu tĩnh (nav.ts). initialItems = menu khách server đọc sẵn (server/menu.ts):
// HTML đầu đã có đúng các mục, nên lúc /api/menu về sidebar không chèn thêm mục (trước đây Sổ tay + Kiểm tra trình độ chen vào,
// đẩy cả cột xuống 72px: CLS trang chủ thành viên). Màn /admin/access › Menu gọi reload() sau khi lưu
// để sidebar đổi ngay.
type MenuState = { items: MenuApiItem[] | null; reload: () => void };

const MenuContext = createContext<MenuState>({ items: null, reload: () => {} });

export function MenuProvider({ initialItems = null, children }: { initialItems?: MenuApiItem[] | null; children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [items, setItems] = useState<MenuApiItem[] | null>(initialItems);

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
