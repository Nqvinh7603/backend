"use client";

import { useEffect } from "react";
import { getProgress, saveReading, setLearned } from "@/features/progress/store";

const STEP = 10;

// Ghi phần trăm đã đọc của bài vào kho tiến độ (cho "Đọc tiếp" ở Hôm nay và trang Tiến độ), theo nấc 10%.
// Chỉ ghi khi người đọc cuộn (không ghi lúc vừa mở trang); cuộn tới cuối bài thì tính là đã học bài đó.
export function ReadingTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const article = document.querySelector<HTMLElement>("[data-reading]");
    if (!article) return;
    let saved = getProgress().reading[slug]?.percent ?? 0;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = article.getBoundingClientRect();
        const total = box.height - window.innerHeight * 0.6;
        const ratio = Math.min(1, Math.max(0, (-box.top + 80) / Math.max(total, 1)));
        const percent = ratio >= 0.98 ? 100 : Math.floor((ratio * 100) / STEP) * STEP;
        if (percent < STEP || percent <= saved) return;
        saved = percent;
        saveReading(slug, percent);
        if (percent === 100) setLearned(slug, true);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [slug]);
  return null;
}
