"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { dealLeft } from "./deal";

// Đồng hồ đếm ngược của ưu đãi, mỗi giây một lần (thôi đếm khi tab ẩn). Giờ máy chỉ đọc sau lần vẽ đầu (Next cấm Date.now()
// lúc dựng sẵn trang): trước đó giữ chỗ bằng chuỗi cùng dạng nhưng ẩn, nên dòng chữ không xô lệch khi số hiện ra.
export function DealCountdown({ until, locale }: { until: string; locale: Locale }) {
  const end = Date.parse(until);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!Number.isFinite(end)) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const tick = () => setNow(Date.now());
    const start = () => {
      tick();
      clearInterval(timer);
      timer = setInterval(tick, 1000);
    };
    const onVisibility = () => (document.hidden ? clearInterval(timer) : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [end]);
  if (!Number.isFinite(end)) return null;
  if (now === null) return <span className="invisible tabular-nums">{dealLeft(86_400_000, locale)}</span>;
  return <span className="tabular-nums">{dealLeft(end - now, locale)}</span>;
}
