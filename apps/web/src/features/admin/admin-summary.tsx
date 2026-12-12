"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useCurrentUser } from "@/features/auth/current-user";
import { has } from "./rbac";
import { SUMMARY_PERMISSIONS, type AdminSummary } from "./sections";
import { useResource } from "./use-resource";
import { useLiveEvent } from "@/features/realtime/live-events";

// Số việc đang chờ của khu quản trị (GET /api/admin/summary, server nhớ 30 s), tải một lần cho cả app: ô số ở sidebar,
// trong menu trượt và thẻ ở Tổng quan cùng đọc từ đây. Chỉ người có quyền đọc ít nhất một con số mới gửi request;
// bấm một mục quản trị ở sidebar thì tải lại (reload) để số khớp sau khi vừa xử lý xong việc. Ngoài ra tự hỏi lại
// mỗi 60 s khi tab đang mở và ngay khi quay lại tab, để việc mới (yêu cầu Pro, đơn báo đã trả) hiện số không cần F5.

type SummaryState = { summary?: AdminSummary; error?: string; isLoading: boolean; canRead: boolean; reload: () => void };
const SummaryContext = createContext<SummaryState>({ isLoading: false, canRead: false, reload: () => {} });

export function useAdminSummary() {
  return useContext(SummaryContext);
}

export function AdminSummaryProvider({ children }: { children: ReactNode }) {
  const { user } = useCurrentUser();
  const canRead = SUMMARY_PERMISSIONS.some((permission) => has(user, permission));
  const summary = useResource<AdminSummary>(canRead ? "/admin/summary" : null);
  const { reload } = summary;
  // Đơn mới / đơn vừa trả (SSE): cập nhật số việc chờ ngay, nhịp 60 giây vẫn giữ làm dự phòng.
  useLiveEvent(["admin.order.created", "admin.order.paid"], () => {
    if (canRead) reload();
  });
  useEffect(() => {
    if (!canRead) return;
    const tick = () => document.visibilityState === "visible" && reload();
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [canRead, reload]);
  return <SummaryContext value={{ summary: summary.data, error: summary.error, isLoading: summary.isLoading, canRead, reload: summary.reload }}>{children}</SummaryContext>;
}
