// Trang Lộ trình cũ (/roadmap/) thành tab Lộ trình ôn của Phỏng vấn (06/12/2026). next.config.ts đọc bảng này (chạy trước
// proxy.ts, nên viết cả dạng có và không có dấu / cuối); permanent = 308. #chặng (link cũ /roadmap/#database) được trình duyệt
// giữ qua chuyển hướng, và tab mới cũng mở chặng theo #id.
export const STUDY_PATH = "/interview/roadmap/";

export const LEGACY_ROADMAP_REDIRECTS = ["", "/en"].flatMap((prefix) =>
  ["/roadmap", "/roadmap/"].map((source) => ({ source: `${prefix}${source}`, destination: `${prefix}${STUDY_PATH}`, permanent: true as const })),
);
