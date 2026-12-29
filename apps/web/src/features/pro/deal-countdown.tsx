"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/i18n";
import { dealLeft, hoursLeft } from "./deal";
import { planChangeCountdown, planChangeLine, type PlanChange } from "./price-change";

// Giờ máy, đổi mỗi giây; null ở lần vẽ đầu và khi không cần đếm (isOn = false). Thôi đếm khi tab ẩn.
export function useNowEachSecond(isOn: boolean): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!isOn) return;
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
  }, [isOn]);
  return now;
}

// Dòng dưới giá của gói sắp đổi giá hoặc ngừng bán: "Từ 01/01/2027: 349.000đ", bảy ngày cuối thành "Còn 2 ngày 04:12:09, sau đó
// 349.000đ". Cùng một dòng chữ nên không xô trang. Trình đọc màn hình chỉ nghe câu ghi ngày, không nghe từng giây.
// isStatic: ngay trên đã có đồng hồ ưu đãi của chính gói này thì giữ dòng ghi ngày, không hiện hai đồng hồ.
export function PlanChangeNote({ plan, locale, className, isStatic = false }: { plan: PlanChange; locale: Locale; className?: string; isStatic?: boolean }) {
  const line = planChangeLine(plan, locale);
  const now = useNowEachSecond(line !== null && !isStatic);
  if (line === null) return null;
  const countdown = now === null ? null : planChangeCountdown(plan, now, locale);
  if (countdown === null) return <span className={className}>{line}</span>;
  return (
    <span className={className}>
      <span className="sr-only">{line}</span>
      <span aria-hidden="true" className="font-medium text-foreground tabular-nums">{countdown}</span>
    </span>
  );
}

// Đồng hồ đếm ngược của ưu đãi, mỗi giây một lần (thôi đếm khi tab ẩn). Giờ máy chỉ đọc sau lần vẽ đầu (Next cấm Date.now()
// lúc dựng sẵn trang): trước đó giữ chỗ bằng chuỗi cùng dạng nhưng ẩn, nên dòng chữ không xô lệch khi số hiện ra.
// format "hm": tổng giờ:phút ("47:05", ưu đãi riêng 48 giờ); mặc định "N ngày hh:mm:ss".
export function DealCountdown({ until, locale, format }: { until: string; locale: Locale; format?: "hm" }) {
  const show = (ms: number) => (format === "hm" ? hoursLeft(ms) : dealLeft(ms, locale));
  const end = Date.parse(until);
  const now = useNowEachSecond(Number.isFinite(end));
  if (!Number.isFinite(end)) return null;
  if (now === null) return <span className="invisible tabular-nums">{show(86_400_000)}</span>;
  return <span className="tabular-nums">{show(end - now)}</span>;
}
