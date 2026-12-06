import { NAV_START_EVENT, isRealNavigation } from "@/features/shell/nav-progress-state";

// Next gọi hàm này đúng lúc một lần chuyển trang phía client bắt đầu (Link, router.push, Back/Forward).
// Thanh tiến độ trên cùng (features/shell/nav-progress.tsx) nghe sự kiện này: bấm là thấy phản hồi ngay, kể cả khi trang
// đích chưa prefetch xong.
export function onRouterTransitionStart(url: string) {
  try {
    if (isRealNavigation(location.href, url)) window.dispatchEvent(new CustomEvent(NAV_START_EVENT, { detail: url }));
  } catch {
    // Thanh tiến độ là phụ: lỗi ở đây không được làm hỏng lần chuyển trang.
  }
}
