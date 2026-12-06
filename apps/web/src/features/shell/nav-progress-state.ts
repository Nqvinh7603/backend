// Sự kiện "bắt đầu chuyển trang" (instrumentation-client.ts phát, nav-progress.tsx nghe).
export const NAV_START_EVENT = "sr:nav-start";
// Chuyển trang nhanh hơn ngần này (trang đã prefetch) thì không hiện thanh, để khỏi nháy.
export const NAV_SHOW_DELAY_MS = 120;
// Phòng khi không bao giờ nhận được tín hiệu xong (lỗi mạng, chuyển hướng ra ngoài): tự ẩn.
export const NAV_GIVE_UP_MS = 15_000;

// Có phải đổi trang thật (đường dẫn hoặc query khác) hay chỉ nhảy tới #mục trong cùng trang.
export function isRealNavigation(from: string, to: string): boolean {
  try {
    const a = new URL(from);
    const b = new URL(to, from);
    return a.origin === b.origin && (a.pathname !== b.pathname || a.search !== b.search);
  } catch {
    return false;
  }
}
