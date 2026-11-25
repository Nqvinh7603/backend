// Khoá của câu hỏi phỏng vấn trong kho tiến độ (lịch Leitner `cards`, điểm `interview`, mục đã lưu "question:<id>").
// Bộ câu hỏi riêng (src/content/interview) dùng "kb-<slug>", slug giống nhau ở cả hai ngôn ngữ.
// Bản cũ (câu rút từ bài viết) dùng "interview-<slug tiêu đề>", khác nhau theo ngôn ngữ; migrate.ts chuyển sang khoá mới.
export const QUESTION_ID_PREFIX = "kb-";
export const LEGACY_QUESTION_PREFIX = "interview-";

export function questionCardId(slug: string) {
  return `${QUESTION_ID_PREFIX}${slug}`;
}

export function isQuestionCardId(id: string) {
  return id.startsWith(QUESTION_ID_PREFIX);
}
