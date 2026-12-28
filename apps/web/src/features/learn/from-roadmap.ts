"use client";

import { useSyncExternalStore } from "react";
import { FROM_ROADMAP } from "./types";

const subscribe = (listener: () => void) => {
  addEventListener("popstate", listener);
  return () => removeEventListener("popstate", listener);
};

// Bài viết và bài tập của chặng 8 tới 13 cũng nằm ở Thư viện và Bài tập. Mở từ Lộ trình thì link mang ?from=roadmap, để menu vẫn tô Lộ
// trình và thanh trên của bài tập dẫn về chặng. Hàm đọc viết tại chỗ: đổi trang phía client thì React đọc lại địa chỉ mới.
export function useFromRoadmap() {
  return useSyncExternalStore(
    subscribe,
    () => new URLSearchParams(location.search).get("from") === "roadmap",
    () => false,
  );
}
export { FROM_ROADMAP };
