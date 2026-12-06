// Lộ trình là trang riêng /roadmap/ (06/12/2026), không còn là tab của Phỏng vấn. Link cũ /interview/roadmap/ chuyển về đây.
// next.config.ts đọc bảng này (chạy trước proxy.ts, nên viết cả dạng có và không có dấu / cuối); permanent = 308.
// #chặng (link cũ /interview/roadmap/#database) được trình duyệt giữ qua chuyển hướng, và trang mới mở chặng theo #id.
export const ROADMAP_PATH = "/roadmap/";

export const LEGACY_ROADMAP_REDIRECTS = ["", "/en"].flatMap((prefix) =>
  ["/interview/roadmap", "/interview/roadmap/"].map((source) => ({ source: `${prefix}${source}`, destination: `${prefix}${ROADMAP_PATH}`, permanent: true as const })),
);
