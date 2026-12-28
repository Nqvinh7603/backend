"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ToolbarLead } from "./list-ui";
import { practiceStrings } from "./strings";

export type Track = "java" | "sql";

// Hai ngôn ngữ trong "Luyện code" trên /project/: Java (bài chạy trên máy chủ, có bộ lọc) và SQL (PostgreSQL trong trình duyệt).
// Tab nằm trong URL (?track=sql), mặc định Java; cả hai danh sách đã dựng sẵn trên server, tab chỉ chọn cái nào hiện.
export function PracticeTracks({ locale, java, sql, counts }: { locale: Locale; java: ReactNode; sql: ReactNode; counts: Record<Track, number> }) {
  const params = useSearchParams();
  return <TracksView locale={locale} java={java} sql={sql} counts={counts} track={params.get("track") === "sql" ? "sql" : "java"} />;
}

// Java | SQL là nút chia đôi ở đầu thanh công cụ của danh sách (ToolbarLead), không phải một hàng tab riêng: mỗi nút là
// một link (?track=sql), bên phải tên là số bài. Nút đang xem là ô trắng trong khung xám nhạt.
export function TracksView({ locale, java, sql, counts, track = "java" }: { locale: Locale; java: ReactNode; sql: ReactNode; counts: Record<Track, number>; track?: Track }) {
  const text = practiceStrings(locale);
  const base = localePath(locale, "/project/");
  const tabs = [
    { key: "java", href: base, label: text.tracks.java, count: counts.java },
    { key: "sql", href: `${base}?track=sql`, label: text.tracks.sql, count: counts.sql },
  ] as const;
  const lead = (
    <nav aria-label={text.tracks.label} className="inline-flex h-9 shrink-0 rounded-lg border border-border bg-muted p-0.5">
      {tabs.map((tab) => {
        const isActive = track === tab.key;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            scroll={false}
            aria-current={isActive ? "page" : undefined}
            className={cn("inline-flex items-center gap-1.5 rounded-md px-3 text-ui whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring", isActive ? "bg-card font-semibold text-foreground shadow-card dark:bg-border-strong" : "font-medium text-muted-foreground hover:text-foreground")}
          >
            {tab.label}
            <span className="font-medium text-muted-foreground tabular-nums">{tab.count}</span>
          </Link>
        );
      })}
    </nav>
  );
  return <ToolbarLead value={lead}>{track === "sql" ? sql : java}</ToolbarLead>;
}
