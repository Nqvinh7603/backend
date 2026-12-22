"use client";

import { type ReactNode, ViewTransition } from "react";
import { canFadePage } from "./page-fade-engine";

const canFade = canFadePage(typeof navigator === "undefined" ? undefined : navigator.vendor);

// Mờ chéo 120 ms khi đổi khu (app/[lang]/template.tsx). WebKit phải bỏ hẳn <ViewTransition>: React gọi startViewTransition mỗi
// khi component này được gắn, kể cả khi enter="none". Nó không sinh DOM, nên server có mà trình duyệt không có cũng không
// lệch hydrate.
export function PageFade({ children }: { children: ReactNode }) {
  if (!canFade) return children;
  return (
    <ViewTransition enter="page-fade" exit="page-fade" default="none">
      {children}
    </ViewTransition>
  );
}
