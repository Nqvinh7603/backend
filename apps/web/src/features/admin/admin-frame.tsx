"use client";

import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { TableSkeleton } from "./list-states";
import { canOpen } from "./sections";
import { adminStrings } from "./strings";

// Khung khu quản trị (mọi trang dưới /admin): chỉ còn cổng quyền. Menu các mục nằm trong sidebar chính của app (nhóm Quản trị,
// features/shell/nav.ts) và trong menu trượt trên điện thoại, nên trang dùng hết bề ngang cho bảng.
// Số việc đang chờ đọc qua useAdminSummary() (features/admin/admin-summary.tsx), tải một lần ở khung app.

export function AdminFrameSkeleton() {
  return (
    <div aria-busy="true">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 mb-6 h-5 w-full max-w-lg" />
      <TableSkeleton />
    </div>
  );
}

export function AdminFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { user, isLoading } = useCurrentUser();

  if (isLoading) return <AdminFrameSkeleton />;
  if (!user || !canOpen(user, "overview")) {
    const text = adminStrings(locale);
    return (
      <div className="flex max-w-xl items-start gap-3 border border-border bg-card p-5">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
        <p className="text-ui text-foreground">{user ? text.forbidden : text.signInFirst}</p>
      </div>
    );
  }
  return children;
}
