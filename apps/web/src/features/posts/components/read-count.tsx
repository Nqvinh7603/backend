"use client";

import { Eye } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatReadCount, readCountLabel } from "../read-count";

type Totals = Record<string, number>;

// Một lần tải cho cả trang (mọi card dùng chung): JSON nhỏ, API cho cache public vài phút. Lỗi thì coi như chưa có số.
let totalsRequest: Promise<Totals> | null = null;
function loadTotals(): Promise<Totals> {
  totalsRequest ??= fetch("/api/posts/reads", { headers: { Accept: "application/json" } })
    .then((response) => (response.ok ? (response.json() as Promise<Totals>) : {}))
    .catch(() => ({}));
  return totalsRequest;
}

// Mắt + số lượt đọc (vd. "1,2k"). HTML được cache ở edge nên số được tải ở trình duyệt; dưới ngưỡng thì không hiện gì.
export function ReadCount({ slug, locale, className, iconClassName = "size-3.5" }: { slug: string; locale: "vi" | "en"; className?: string; iconClassName?: string }) {
  const [total, setTotal] = useState<number | undefined>(undefined);
  useEffect(() => {
    let active = true;
    loadTotals().then((totals) => {
      if (active) setTotal(totals[slug]);
    });
    return () => {
      active = false;
    };
  }, [slug]);
  const text = formatReadCount(total, locale);
  if (!text || total === undefined) return null;
  const label = readCountLabel(total, locale);
  return (
    <span className={cn("flex items-center gap-1.5 tabular-nums", className)} title={label}>
      <Eye className={iconClassName} aria-hidden="true" />
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
