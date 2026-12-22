// WebKit (Safari, mọi trình duyệt iOS) chụp cả trang trên luồng chính trước khi mờ chéo. Đo 22/12/2026 (Playwright WebKit, Apple M4):
// mỗi lần chuyển khu đứng hình tổng ~39 ms, bỏ mờ chéo còn ~12 ms; khung tệ nhất 43 ms còn 29 ms. Nên WebKit đổi trang tức thì,
// như trình duyệt chưa có View Transitions API.
export function canFadePage(vendor: string | undefined): boolean {
  return !vendor?.startsWith("Apple");
}
