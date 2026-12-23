"use client";

import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useAdminSummary } from "./admin-summary";
import { areaStrings } from "./area-strings";
import { badgesOf, pageHref, type AdminPageKey } from "./sections";

// Hàng tab ngang trong đầu trang quản trị: mỗi tab là một link (URL riêng, Back và chia sẻ link giữ tab). Đây là phần của đầu
// trang, không phải cột menu thứ hai: sidebar chính vẫn là nơi điều hướng duy nhất. Số bên cạnh nhãn: việc đang chờ (ô nhấn,
// từ /api/admin/summary) hoặc số dòng của tab (chữ xám, do bảng báo lên). Màn hẹp thì hàng tab cuộn ngang.
export function AdminTabs({ locale, tabs, current, label, counts }: { locale: Locale; tabs: AdminPageKey[]; current: AdminPageKey; label: string; counts?: Partial<Record<AdminPageKey, number>> }) {
  const text = areaStrings(locale);
  const { summary } = useAdminSummary();
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-border">
        {tabs.map((key) => {
          const isActive = key === current;
          const pending = badgesOf(key).reduce((sum, badge) => sum + (summary?.[badge] ?? 0), 0);
          const count = counts?.[key];
          return (
            <li key={key}>
              <Link
                href={pageHref(locale, key)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative -mb-px flex h-10 items-center gap-2 border-b-2 px-3 text-ui whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  isActive ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {text.pages[key].label}
                {pending > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-primary px-1.5 text-meta font-semibold text-primary-foreground tabular-nums">
                    <span aria-hidden="true">{pending > 99 ? "99+" : pending}</span>
                    <span className="sr-only">{text.pending(pending)}</span>
                  </span>
                ) : (
                  count !== undefined && <span className="text-meta font-normal text-muted-foreground tabular-nums">{count.toLocaleString(locale === "vi" ? "vi-VN" : "en-US")}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
