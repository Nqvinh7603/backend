import { Suspense } from "react";
import { NotFoundView } from "@/features/shell/not-found-view";

// 404 trong khung site (sidebar, header) thay cho trang đen mặc định của Next: link về Bài tập, Phỏng vấn, trang chủ.
// Ngôn ngữ đọc từ đường dẫn (usePathname) nên phải nằm trong Suspense khi bật cacheComponents.
export default function NotFound() {
  return (
    <Suspense fallback={<div className="min-h-[60dvh]" />}>
      <NotFoundView />
    </Suspense>
  );
}
