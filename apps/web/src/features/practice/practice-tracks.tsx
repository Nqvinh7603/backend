"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { LinkTabs } from "@/components/link-tabs";
import { localePath, type Locale } from "@/lib/i18n";
import { practiceStrings } from "./strings";

export type Track = "java" | "sql";

// Hai tab trong "Luyện code" trên /project/: Java (bài chạy trên máy chủ, có bộ lọc) và SQL (PostgreSQL trong trình duyệt).
// Tab nằm trong URL (?track=sql), mặc định Java; cả hai danh sách đã dựng sẵn trên server, tab chỉ chọn cái nào hiện.
export function PracticeTracks({ locale, java, sql, counts }: { locale: Locale; java: ReactNode; sql: ReactNode; counts: Record<Track, number> }) {
  const params = useSearchParams();
  return <TracksView locale={locale} java={java} sql={sql} counts={counts} track={params.get("track") === "sql" ? "sql" : "java"} />;
}

export function TracksView({ locale, java, sql, counts, track = "java" }: { locale: Locale; java: ReactNode; sql: ReactNode; counts: Record<Track, number>; track?: Track }) {
  const text = practiceStrings(locale);
  const base = localePath(locale, "/project/");
  return (
    <>
      <LinkTabs
        label={text.tracks.label}
        scroll={false}
        className="mt-4"
        tabs={[
          { href: base, label: text.tracks.java, count: counts.java, isActive: track === "java" },
          { href: `${base}?track=sql`, label: text.tracks.sql, count: counts.sql, isActive: track === "sql" },
        ]}
      />
      <div className="mt-4">{track === "sql" ? sql : java}</div>
    </>
  );
}
