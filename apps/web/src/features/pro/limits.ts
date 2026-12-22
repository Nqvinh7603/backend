// Số câu AI chấm mỗi ngày theo tầng (mặc định app.ai.answers-per-day trong application.yml của API; plans-compare.test.ts so lại).
// File riêng không "use client": trang dựng ở server (phiếu chấm mẫu trang chủ, màn đăng ký) đọc được số thật.
export const AI_ANSWERS_PER_DAY = { free: 2, pro: 10, max: 30 } as const;
