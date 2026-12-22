"use client";

import type { ReactNode } from "react";
import { useProgressSettled } from "@/features/progress/use-progress";

// Các khối cài đặt dưới số liệu tiến độ: chỉ hiện khi phần trên đã biết cao bao nhiêu, để không nhảy chỗ trước mắt người dùng.
// Vẫn nằm trong trang từ đầu (invisible), nên link neo #connections, #delete-account cuộn tới được.
export function AfterProgress({ children }: { children: ReactNode }) {
  return <div className={useProgressSettled() ? undefined : "invisible"}>{children}</div>;
}
