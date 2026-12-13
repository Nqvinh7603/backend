"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { dealLeft, hoursLeft } from "./deal";

// Đồng hồ đếm ngược của ưu đãi, mỗi giây một lần (thôi đếm khi tab ẩn). Giờ máy chỉ đọc sau lần vẽ đầu (Next cấm Date.now()
// lúc dựng sẵn trang): trước đó giữ chỗ bằng chuỗi cùng dạng nhưng ẩn, nên dòng chữ không xô lệch khi số hiện ra.
// format "hm": tổng giờ:phút ("47:05", ưu đãi riêng 48 giờ); mặc định "N ngày hh:mm:ss".
export function DealCountdown({ until, locale, format }: { until: string; locale: Locale; format?: "hm" }) {
  const show = (ms: number) => (format === "hm" ? hoursLeft(ms) : dealLeft(ms, locale));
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
  if (now === null) return <span className="invisible tabular-nums">{show(86_400_000)}</span>;
  return <span className="tabular-nums">{show(end - now)}</span>;
}
