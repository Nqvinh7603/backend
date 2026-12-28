import type { Locale } from "@/lib/i18n";

// Chữ của mục Bài tập ("Tự tay làm" theo dự án MiniWallet).
const strings = {
  vi: {
    title: "Bài tập code và dự án",
    lead: "Tự tay dựng ví điện tử MiniWallet qua từng chặng. Mỗi bài có nhiệm vụ, các bước để tick, kết quả phải thấy và một cách phá thử.",
    phase: (number: number) => `Chặng ${number}`,
    comingSoon: "Chưa có bài tập ở chặng này.",
    steps: (done: number, total: number) => `${done}/${total} bước`,
    intro: "Đọc giới thiệu dự án",
    all: "Bài tập",
    task: "Nhiệm vụ",
    writeYourself: "Tự viết",
    checklist: "Các bước",
    expected: "Kết quả phải thấy",
    breakIt: "Thử phá",
    questions: "Agent hỏi lại bạn",
    source: "Đọc bài gốc",
    prev: "Bài trước",
    next: "Bài tiếp",
    labOf: (number: number, total: number) => `Bài ${number}/${total}`,
    done: "Xong",
  },
  en: {
    title: "Code exercises and project",
    lead: "Build the MiniWallet e-wallet yourself, stage by stage. Each exercise has a task, steps to tick, what you should see and one way to break it.",
    phase: (number: number) => `Stage ${number}`,
    comingSoon: "No exercises in this stage yet.",
    steps: (done: number, total: number) => `${done}/${total} steps`,
    intro: "Read the project intro",
    all: "Exercises",
    task: "Task",
    writeYourself: "Write yourself",
    checklist: "Steps",
    expected: "What you should see",
    breakIt: "Break it",
    questions: "Questions the agent asks you",
    source: "Read the source post",
    prev: "Previous",
    next: "Next",
    labOf: (number: number, total: number) => `Exercise ${number} of ${total}`,
    done: "Done",
  },
};

export type LabStrings = (typeof strings)["vi"];

export function labStrings(locale: Locale): LabStrings {
  return strings[locale];
}
