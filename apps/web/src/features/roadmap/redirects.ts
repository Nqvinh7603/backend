// Lộ trình ôn phỏng vấn ở /roadmap/interview/ (27/12/2026; trước đó ở /roadmap/, giờ là lộ trình học từ số 0). Link cũ
// /interview/roadmap/ chuyển về đây. Máy nào còn nhớ 308 cũ tới /roadmap/#database thì trang Lộ trình đưa tiếp (learn/path-view.tsx).
// next.config.ts đọc bảng này (chạy trước proxy.ts, nên viết cả dạng có và không có dấu / cuối); permanent = 308.
// #chặng (link cũ /interview/roadmap/#database) được trình duyệt giữ qua chuyển hướng, và trang mới mở chặng theo #id.
export const INTERVIEW_ROADMAP_PATH = "/roadmap/interview/";

export const LEGACY_ROADMAP_REDIRECTS = ["", "/en"].flatMap((prefix) =>
  ["/interview/roadmap", "/interview/roadmap/"].map((source) => ({ source: `${prefix}${source}`, destination: `${prefix}${INTERVIEW_ROADMAP_PATH}`, permanent: true as const })),
);
