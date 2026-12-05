// Danh sách "Bắt đầu" của thành viên mới (05/12/2026): 7 ngày đầu sau khi đăng ký, tới khi xong hoặc bấm ẩn.
// Ba bước, mỗi bước dẫn thẳng tới một mục dễ để bắt đầu:
//   answer      mở một câu phỏng vấn, đọc thẻ chốt 30 giây, bấm "Đánh dấu đã học"
//   code        chạy ví dụ của một bài Luyện code
//   simulation  xem một mô phỏng tới bước cuối
// API (GET /api/onboarding) là nơi quyết định và lưu: (a), (b) đọc từ bảng tiến độ thật, (c) do trình mô phỏng báo.
// Ở máy này, (a) còn được đánh dấu ngay khi kho tiến độ có thẻ (đồng bộ lên API trễ vài giây).
export type StepKey = "answer" | "code" | "simulation";
// level: câu trả lời ở bước chào mừng (junior | middle | senior), để link của từng bước theo đúng level; API cũ không có.
export type OnboardingState = { visible: boolean; steps: Record<StepKey, boolean>; done: number; total: number; completed: boolean; endsAt?: string | null; level?: string | null };

export const STEP_ORDER: StepKey[] = ["answer", "code", "simulation"];

// Mục khởi đầu: câu free cấp Junior, bài code dễ miễn phí, mô phỏng cache-aside (cùng chủ đề với câu hỏi).
export const STARTERS: Record<StepKey, string> = {
  answer: "/interview/caching-redis/cache-aside-pattern/",
  code: "/practice/sua-ai-hashmap-key-thieu-hashcode/",
  simulation: "/architecture/cache-aside/",
};

export type ChecklistView = { isShown: boolean; steps: { key: StepKey; isDone: boolean }[]; done: number; total: number; next: StepKey | null; isComplete: boolean; level: string | null };

export function checklistView(state: OnboardingState | null | undefined, local: { hasLearnedCard: boolean }): ChecklistView {
  const server = state?.steps ?? { answer: false, code: false, simulation: false };
  const steps = STEP_ORDER.map((key) => ({ key, isDone: Boolean(server[key]) || (key === "answer" && local.hasLearnedCard) }));
  const done = steps.filter((step) => step.isDone).length;
  return {
    isShown: Boolean(state?.visible),
    steps,
    done,
    total: STEP_ORDER.length,
    next: steps.find((step) => !step.isDone)?.key ?? null,
    isComplete: Boolean(state?.completed) || done === STEP_ORDER.length,
    level: state?.level ?? null,
  };
}

// Mừng đúng một lần: khi danh sách đang hiện đã xong cả ba bước (người dùng đóng lời mừng thì API ẩn danh sách luôn).
export function shouldCelebrate(view: ChecklistView, alreadyCelebrated: boolean) {
  return view.isShown && view.isComplete && !alreadyCelebrated;
}
