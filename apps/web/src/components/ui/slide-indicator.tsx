"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// Dấu "đang chọn" trượt giữa các mục (gạch chân tab, nền mục sidebar). Đặt làm con của khung chứa các mục (khung cần
// `relative`); nó tìm mục khớp `selector` đang hiện, rồi dịch + giãn tới đúng chỗ bằng transform (không đổi bố cục).
// Lần đặt đầu không chạy hiệu ứng; từ lần sau trượt 200 ms. Khi đã gắn, khung chứa có data-indicator để CSS của mục bỏ
// dấu tĩnh của nó (trước khi JS chạy, mục vẫn tự vẽ dấu đang chọn, nên trang tĩnh không mất gì).
// Thanh tab nằm trong trang (gắn lại khi đổi trang) vẫn trượt: nhớ chỗ cũ theo `aria-label` của khung trong 1,5 giây.
// Cỡ gốc 100px chứ không phải 1px: ở màn có dpr lẻ (1.6, 1.8, thu phóng trình duyệt) 1px bị làm tròn thành 2 điểm ảnh, giãn lên thì
// dấu dài hơn mục 10–25% (nền mục sidebar đè xuống mục dưới).
const BASE = 100;
const lastPlacement = new Map<string, { transform: string; at: number }>();

export function SlideIndicator({ selector = '[aria-current="page"]', axis = "x", className }: { selector?: string; axis?: "x" | "y"; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const indicator = ref.current;
    const container = indicator?.parentElement;
    if (!indicator || !container) return;
    let frame = 0;
    const place = () => {
      const active = Array.from(container.querySelectorAll<HTMLElement>(selector)).find((element) => element.getClientRects().length > 0);
      if (!active) {
        indicator.style.opacity = "0";
        return;
      }
      const box = container.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      if (axis === "x") {
        const x = rect.left - box.left + container.scrollLeft;
        indicator.style.transform = `translateX(${x}px) scaleX(${rect.width / BASE})`;
      } else {
        const y = rect.top - box.top + container.scrollTop;
        // Dọc: chiều cao thật chứ không giãn, để góc bo của nền không méo.
        indicator.style.height = `${rect.height}px`;
        indicator.style.transform = `translateY(${y}px)`;
      }
      indicator.style.opacity = "1";
      if (key) lastPlacement.set(key, { transform: indicator.style.transform, at: Date.now() });
      if (!indicator.dataset.ready) frame = requestAnimationFrame(() => (indicator.dataset.ready = ""));
    };
    const key = container.getAttribute("aria-label");
    const previous = key ? lastPlacement.get(key) : undefined;
    container.dataset.indicator = "";
    if (previous && Date.now() - previous.at < 1500) {
      indicator.style.transform = previous.transform;
      indicator.style.opacity = "1";
      indicator.dataset.ready = "";
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(place)));
    } else place();
    const mutations = new MutationObserver(place);
    mutations.observe(container, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-current", "data-state", "class"] });
    const resize = new ResizeObserver(place);
    resize.observe(container);
    for (const child of Array.from(container.children)) resize.observe(child);
    container.addEventListener("transitionend", place);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize.disconnect();
      container.removeEventListener("transitionend", place);
      delete container.dataset.indicator;
    };
  }, [selector, axis]);
  return <span ref={ref} aria-hidden="true" className={cn("slide-indicator absolute left-0 opacity-0", axis === "x" ? "bottom-0 h-0.5 w-[100px]" : "top-0 w-full", className)} />;
}
