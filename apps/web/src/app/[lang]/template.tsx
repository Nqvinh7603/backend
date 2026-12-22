import { PageFade } from "@/features/shell/page-fade";

// Chuyển trang (13/12/2026): template gắn lại mỗi khi đổi sang khu khác (Phỏng vấn → Bài viết…), nên <ViewTransition> có
// lần "enter" trong transition điều hướng của Next và trình duyệt mờ chéo 120 ms (globals.css .page-fade). Đổi tab trong
// cùng một khu không gắn lại template, nên không mờ. Safari (WebKit) và trình duyệt chưa có
// View Transitions API: đổi trang tức thì (lý do và số đo: features/shell/page-fade-engine.ts).
// Next 16.3+ bật view transition sẵn trong App Router (node_modules/next/dist/docs/01-app/02-guides/view-transitions.md).
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageFade>{children}</PageFade>;
}
