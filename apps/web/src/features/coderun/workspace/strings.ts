import type { Locale } from "@/lib/i18n";

// Chữ của khung làm bài dùng chung cho Java và SQL (features/coderun/workspace).
const strings = {
  vi: {
    list: "Danh sách",
    prev: "Bài trước",
    next: "Bài tiếp",
    tabs: {
      statement: "Đề bài",
      help: "Gợi ý & lời giải",
      submissions: "Bài nộp",
    },
    tabsLabel: "Nội dung bài",
    mobile: { statement: "Đề bài", code: "Code", result: "Kết quả" },
    mobileLabel: "Chuyển khung",
    console: { tests: "Test case", result: "Kết quả" },
    consoleLabel: "Chạy thử",
    resizeColumns: "Kéo để đổi bề ngang đề bài và editor",
    resizeRows: "Kéo để đổi chiều cao editor và khung kết quả",
    shortcuts: "⌘/Ctrl + Enter để chạy, thêm Shift để nộp bài",
    caseChip: (n: number) => `Case ${n}`,
    addCase: "Thêm test",
    removeCase: (n: number) => `Xoá case ${n}`,
    noRunYet: "Chạy code để xem kết quả ở đây.",
    submissionsEmpty: "Chưa có lần chạy nào trong phiên này.",
    submissionsNote: "Các lần chạy và nộp trong phiên này (chỉ trình duyệt này).",
    runKind: { run: "Chạy", submit: "Nộp" },
    status: {
      accepted: "Đạt",
      passed: "Qua ví dụ",
      failed: "Chưa đạt",
      error: "Lỗi",
    },
    passedOf: (passed: number, total: number) => `${passed}/${total} test`,
    ms: (value: number) => `${value} ms`,
  },
  en: {
    list: "All exercises",
    prev: "Previous",
    next: "Next",
    tabs: {
      statement: "Problem",
      help: "Hints & solution",
      submissions: "Submissions",
    },
    tabsLabel: "Exercise content",
    mobile: { statement: "Problem", code: "Code", result: "Result" },
    mobileLabel: "Switch panel",
    console: { tests: "Test cases", result: "Result" },
    consoleLabel: "Try it",
    resizeColumns: "Drag to resize the problem and the editor",
    resizeRows: "Drag to resize the editor and the result panel",
    shortcuts: "⌘/Ctrl + Enter runs, add Shift to submit",
    caseChip: (n: number) => `Case ${n}`,
    addCase: "Add test",
    removeCase: (n: number) => `Remove case ${n}`,
    noRunYet: "Run your code to see the result here.",
    submissionsEmpty: "No runs in this session yet.",
    submissionsNote: "Runs and submissions in this session (this browser only).",
    runKind: { run: "Run", submit: "Submit" },
    status: {
      accepted: "Accepted",
      passed: "Examples pass",
      failed: "Not yet",
      error: "Error",
    },
    passedOf: (passed: number, total: number) => `${passed}/${total} tests`,
    ms: (value: number) => `${value} ms`,
  },
} satisfies Record<Locale, unknown>;

export function workspaceStrings(locale: Locale) {
  return strings[locale];
}
