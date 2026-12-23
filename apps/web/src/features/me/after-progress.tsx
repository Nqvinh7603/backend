"use client";

import type { ReactNode } from "react";
import { useProgressSettled } from "@/features/progress/use-progress";
import { cn } from "@/lib/utils";
import "./me.css";

// Các khối cài đặt dưới số liệu tiến độ: chỉ hiện khi phần trên đã biết cao bao nhiêu, để không nhảy chỗ trước mắt người dùng.
// Vẫn nằm trong trang từ đầu (invisible), nên link neo #connections, #delete-account cuộn tới được.
export function AfterProgress({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={cn("me-settings", !useProgressSettled() && "invisible")} aria-labelledby="account-settings">
      <h2 id="account-settings" className="text-title-sm text-foreground sm:text-title">
        {title}
      </h2>
      <div className="me-settings-grid">{children}</div>
    </section>
  );
}
