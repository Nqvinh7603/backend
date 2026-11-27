import type { Locale } from "@/lib/i18n";
import type { Verdict } from "./api";

// Chữ của khối "Viết code và chạy" trên trang bài tập.
const strings = {
  vi: {
    heading: "Viết code và chạy",
    lead: (examples: number, hidden: number) => `${examples} ví dụ để chạy thử, ${hidden} test ẩn khi nộp. Code chạy trên máy chủ trong một sandbox không mạng.`,
    limits: (ms: number, mb: number) => `Giới hạn mỗi test: ${(ms / 1000).toLocaleString("vi-VN")} giây, ${mb} MB`,
    run: "Chạy ví dụ",
    submit: "Nộp bài",
    reset: "Về code mẫu",
    resetConfirm: "Thay code đang viết bằng code mẫu?",
    shortcut: "Ctrl/⌘ + Enter để chạy ví dụ",
    loading: "Đang tải bài…",
    unavailable: "Chưa tải được bài tập.",
    retry: "Thử lại",
    queued: (position: number) => (position > 0 ? `Đang chờ, còn ${position} lượt trước bạn…` : "Đang chờ sandbox trống…"),
    running: "Đang biên dịch và chạy…",
    failed: "Sandbox gặp lỗi khi chạy bài này. Thử lại sau ít phút.",
    rateLimited: (seconds: number) => `Bạn chạy hơi nhiều. Thử lại sau ${seconds} giây.`,
    offline: "Máy chạy code đang tắt. Thử lại sau.",
    compileError: "Lỗi biên dịch",
    line: (line: number) => `Dòng ${line}`,
    accepted: "Đúng hết. Bài đã được đánh dấu hoàn thành.",
    passed: (passed: number, total: number) => `Qua ${passed}/${total} test`,
    example: (n: number) => `Ví dụ ${n}`,
    hidden: (n: number) => `Test ẩn ${n}`,
    input: "Đầu vào",
    expected: "Kết quả đúng",
    actual: "Bạn in ra",
    stderr: "stderr",
    empty: "(trống)",
    solved: "Đã giải",
    statement: "Đề bài",
    results: "Kết quả",
    examplesTitle: "Ví dụ",
  },
  en: {
    heading: "Write code and run it",
    lead: (examples: number, hidden: number) => `${examples} examples to try, ${hidden} hidden tests on submit. Code runs on the server in a sandbox with no network.`,
    limits: (ms: number, mb: number) => `Per test: ${(ms / 1000).toLocaleString("en-US")} s, ${mb} MB`,
    run: "Run examples",
    submit: "Submit",
    reset: "Reset to starter",
    resetConfirm: "Replace your code with the starter code?",
    shortcut: "Ctrl/⌘ + Enter runs the examples",
    loading: "Loading the exercise…",
    unavailable: "Could not load the exercise.",
    retry: "Try again",
    queued: (position: number) => (position > 0 ? `Waiting, ${position} ahead of you…` : "Waiting for a free sandbox…"),
    running: "Compiling and running…",
    failed: "The sandbox failed on this run. Try again in a few minutes.",
    rateLimited: (seconds: number) => `You are running a lot. Try again in ${seconds} s.`,
    offline: "The code runner is offline. Try again later.",
    compileError: "Compile error",
    line: (line: number) => `Line ${line}`,
    accepted: "All tests pass. The exercise is marked as solved.",
    passed: (passed: number, total: number) => `${passed}/${total} tests passed`,
    example: (n: number) => `Example ${n}`,
    hidden: (n: number) => `Hidden test ${n}`,
    input: "Input",
    expected: "Expected",
    actual: "Your output",
    stderr: "stderr",
    empty: "(empty)",
    solved: "Solved",
    statement: "Problem",
    results: "Results",
    examplesTitle: "Examples",
  },
} satisfies Record<Locale, unknown>;

const verdicts: Record<Locale, Record<Verdict, string>> = {
  vi: { PASSED: "Đúng", WRONG_ANSWER: "Sai kết quả", TIME_LIMIT: "Quá thời gian", MEMORY_LIMIT: "Quá bộ nhớ", OUTPUT_LIMIT: "In quá nhiều", RUNTIME_ERROR: "Lỗi khi chạy", NOT_RUN: "Chưa chạy" },
  en: { PASSED: "Passed", WRONG_ANSWER: "Wrong answer", TIME_LIMIT: "Time limit", MEMORY_LIMIT: "Memory limit", OUTPUT_LIMIT: "Output limit", RUNTIME_ERROR: "Runtime error", NOT_RUN: "Not run" },
};

export function codeStrings(locale: Locale) {
  return strings[locale];
}

export function verdictLabel(locale: Locale, verdict: Verdict) {
  return verdicts[locale][verdict];
}
