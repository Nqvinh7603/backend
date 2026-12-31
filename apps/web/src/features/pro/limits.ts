// Số câu AI chấm mỗi ngày theo tầng (mặc định app.ai.answers-per-day trong application.yml của API; plans-compare.test.ts so lại).
// File riêng không "use client": trang dựng ở server (phiếu chấm mẫu trang chủ, màn đăng ký) đọc được số thật.
export const AI_ANSWERS_PER_DAY = { free: 2, pro: 10, max: 30 } as const;
// Tin nhắn hỏi Otto mỗi ngày theo tầng.
export const OTTO_PER_DAY = { free: 5, pro: 30, max: 100 } as const;
// Số bài Max mở thêm, đếm từ nội dung API đang phục vụ (apps/api/src/main/resources/review-pr, incident-labs);
// plans-compare.test.ts đếm lại thư mục để số trên thẻ không lệch khi thêm bài.
export const MAX_CONTENT = { reviewPr: 30, incidentLabs: 5 } as const;
// Giới hạn mỗi ngày của Pro và Max (mặc định PRO_DAILY_LIMIT, CODE_RUNS_PER_DAY của API; policy.test.ts đối chiếu application.yml).
export const DAILY_LIMITS = { proAnswers: 60, codeRuns: 200 } as const;
