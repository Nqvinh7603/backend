// Nút Discord nổi (08/12/2026): ẩn ở màn làm việc, nơi góc phải dưới là chỗ của nội dung hoặc nút điều khiển riêng.
// pathname đã bỏ tiền tố ngôn ngữ (stripLocale). Danh sách, trang đọc, trang giới thiệu vẫn hiện nút.
const HIDDEN_ON: RegExp[] = [
  /^\/admin(\/|$)/, // khu quản trị
  /^\/practice\/(?!sql\/?$)[^/]+/, // bài code /practice/<bài> và SQL /practice/sql/<bài> (không phải danh sách /practice/sql/)
  /^\/project\/[^/]+/, // bài lab có trình soạn code /project/<lab>
  /^\/review-pr\/[^/]+/, // màn review PR /review-pr/<bài>
  /^\/incident-labs\/[^/]+/, // bàn trực sự cố /incident-labs/<bài>
  /^\/interview\/(mock|quiz)(\/|$)/, // phỏng vấn thử, làm quiz
  /^\/interview\/[^/]+\/[^/]+/, // trình đọc câu hỏi /interview/<chủ đề>/<câu> (thanh dưới riêng)
  /^\/me\/boards\/[^/]+/, // bảng kanban đầy màn hình
];

export function isFabHiddenOn(pathname: string): boolean {
  return HIDDEN_ON.some((pattern) => pattern.test(pathname));
}

// Bấm ✕: ẩn 14 ngày. Giá trị lưu là mốc thời gian (ms) lúc bấm; hỏng hay thiếu thì coi như chưa ẩn.
export const FAB_DISMISS_KEY = "sr.discord-fab-dismissed";
export const FAB_DISMISS_MS = 14 * 24 * 60 * 60 * 1000;

export function isFabDismissed(stored: string | null, now: number): boolean {
  const at = Number(stored);
  if (!stored || !Number.isFinite(at)) return false;
  return now - at >= 0 && now - at < FAB_DISMISS_MS;
}
