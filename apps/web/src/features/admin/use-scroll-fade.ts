"use client";

import { useCallback, useState, type CSSProperties } from "react";

const FADE = "32px";

// Hàng cuộn ngang (tab, bảng rộng): mép mờ dần ở phía còn nội dung bị khuất, để biết còn mục (responsive R10).
// Trả về callback ref + style; tính lại khi cuộn hoặc đổi kích thước.
// onlyEnd: bảng có cột đầu dính trái thì chỉ mờ mép phải, mờ mép trái sẽ che cột dính.
export function useScrollFade<T extends HTMLElement>({ onlyEnd = false }: { onlyEnd?: boolean } = {}) {
  const [edges, setEdges] = useState({ start: false, end: false });
  const ref = useCallback((node: T | null) => {
    if (!node) return;
    const update = () => {
      const start = !onlyEnd && node.scrollLeft > 1;
      const end = node.scrollLeft + node.clientWidth < node.scrollWidth - 1;
      setEdges((previous) => (previous.start === start && previous.end === end ? previous : { start, end }));
    };
    const observer = new ResizeObserver(update);
    observer.observe(node);
    node.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", update);
    };
  }, [onlyEnd]);
  const mask = edges.start || edges.end ? `linear-gradient(to right, ${edges.start ? "transparent" : "#000"}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${edges.end ? "transparent" : "#000"})` : undefined;
  const style: CSSProperties | undefined = mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined;
  return { ref, style };
}
