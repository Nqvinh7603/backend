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
    all: "Bài tập MiniWallet",
    task: "Nhiệm vụ",
    writeYourself: "Tự viết",
    checklist: "Các bước",
    checklistLead: "Làm lần lượt trên máy của bạn. Thấy đúng kết quả thì đánh dấu bước đó, phần này bạn tự chấm và không cần nộp.",
    expected: "Kết quả cần thấy",
    breakIt: "Thử gây lỗi",
    questions: "Câu hỏi để tự trả lời",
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
    all: "MiniWallet labs",
    task: "Task",
    writeYourself: "Write yourself",
    checklist: "Steps",
    checklistLead: "Work through them in order on your own machine. Tick a step once you see the right result. You check this part yourself, so there is nothing to submit.",
    expected: "What you should see",
    breakIt: "Break it",
    questions: "Questions to answer yourself",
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
