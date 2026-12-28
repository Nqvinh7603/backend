import type { Locale } from "@/lib/i18n";

// Chữ của mục Bài tập ("Tự tay làm" theo dự án MiniWallet).
const strings = {
  vi: {
    title: "Bài tập code và dự án",
    lead: "Bài tập trên dự án ví MiniWallet. Mỗi bài có nhiệm vụ, các bước, kết quả cần thấy và một lỗi để bạn thử gây ra.",
    phase: (number: number) => `Chặng ${number}`,
    comingSoon: "Chưa có bài tập ở chặng này.",
    steps: (done: number, total: number) => `${done}/${total} bước`,
    intro: "Đọc giới thiệu dự án",
    all: "Bài tập",
    task: "Nhiệm vụ",
    writeYourself: "Tự viết",
    checklist: "Các bước",
    expected: "Kết quả phải thấy",
    breakIt: "Thử gây lỗi",
    questions: "Agent hỏi lại bạn",
    source: "Đọc bài gốc",
    prev: "Bài trước",
    next: "Bài tiếp",
    labOf: (number: number, total: number) => `Bài ${number}/${total}`,
    done: "Xong",
  },
  en: {
    title: "Code exercises and project",
    lead: "Labs on the MiniWallet project. Each one has a task, steps, the result to expect and one fault to cause.",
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
