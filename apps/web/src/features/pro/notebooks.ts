"use client";

import { api } from "@/features/api/client";
import type { ProCombo, ProOrder } from "./types";

// Sổ tay bán lẻ, mua một lần dùng mãi, KHÔNG nằm trong Pro hay Max (apps/api: NotebookController).
// Trước khi mở bán (NOTEBOOK_PUBLIC=false) chỉ chủ site thấy danh mục và đặt được đơn; người khác nhận 404.
export type NotebookId = "java-core" | "java-concurrency" | "database" | "spring" | "system-design" | "docker-devops" | "automation-testing";
export const NOTEBOOK_IDS: readonly NotebookId[] = ["java-core", "java-concurrency", "database", "spring", "system-design", "docker-devops", "automation-testing"];

// GET /api/notebooks/entitlements: id sổ tay mình đọc được (chủ site: đủ cả 6). comboPriceVnd: giá trọn bộ cho mình
// lúc này (đã trừ giá các cuốn đã có); null khi đã có đủ hoặc chưa mở bán cho mình.
export type NotebookEntitlements = { notebooks: NotebookId[]; all: boolean; comboPriceVnd?: number | null };

// GET /api/notebooks/catalog (công khai khi đã mở bán): plan là mã gói dùng ở thanh toán.
export type NotebookCatalogItem = { id: NotebookId | "all"; plan: string; name: string; priceVnd: number };
// proCombo: combo Pro 3 tháng + trọn bộ (mua ở trang thanh toán Pro, ?plan=<code>); null khi mình không mua được (đã có đủ 6 cuốn,
// Pro trọn đời) hoặc chưa tới ngày bán. API cũ không có trường này.
export type NotebookCatalog = { notebooks: NotebookCatalogItem[]; combo?: NotebookCatalogItem | null; paymentsEnabled: boolean; proCombo?: ProCombo | null };

export function getNotebookEntitlements(): Promise<NotebookEntitlements> {
  return api<NotebookEntitlements>("/notebooks/entitlements");
}

export function getNotebookCatalog(locale: "vi" | "en"): Promise<NotebookCatalog> {
  return api<NotebookCatalog>(`/notebooks/catalog?locale=${locale}`);
}

// POST /api/notebooks/{id}/orders ("all" = trọn bộ): cùng đơn VietQR như /api/pro/orders, trả ProOrder (tier NOTEBOOK).
// 409 notebook_owned: đã có cuốn này (hoặc đã có đủ cả 6 khi mua trọn bộ). Xác nhận "đã chuyển" vẫn qua /pro/orders/{code}/claim.
export function createNotebookOrder(id: NotebookId | "all", locale: "vi" | "en"): Promise<ProOrder> {
  return api<ProOrder>(`/notebooks/${id}/orders`, { method: "POST", body: { locale } });
}

export function ownsNotebook(entitlements: NotebookEntitlements | null | undefined, id: NotebookId): boolean {
  return !!entitlements && (entitlements.all || entitlements.notebooks.includes(id));
}
