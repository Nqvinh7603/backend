import type { PracticeSample } from "@/features/access/gate";
import type { Locale } from "@/lib/i18n";

const vi = {
  back: "Luyện tập",
  minutes: (n: number) => `Khoảng ${n} phút`,
  open: "Bài mẫu, ai cũng mở được",
  lead: {
    "review-pr": "Đọc diff và tự tìm lỗi trước. Sau đó mở từng nhận xét để so với bạn.",
    "incident-labs": "Đọc cảnh báo, số đo và log, rồi chọn nguyên nhân gốc.",
    "aws-labs": "Đây là bài 1, đọc được mà không cần tài khoản. Muốn chạy script và được chấm thì đăng nhập, bài này miễn phí.",
  } satisfies Record<PracticeSample, string>,
  diff: "Thay đổi trong PR",
  findings: (n: number) => `PR này có ${n} lỗi`,
  findingsLead: "Ghi lại lỗi bạn thấy rồi hãy mở.",
  show: (n: number) => `Mở lỗi ${n}`,
  hide: "Ẩn",
  lines: (from: number, to: number) => `Dòng ${from}–${to}`,
  fix: "Cách sửa",
  alert: "Cảnh báo",
  metrics: "Số đo",
  metric: "Chỉ số",
  logs: "Log lúc xảy ra",
  right: "Đúng.",
  wrong: "Chưa đúng.",
  resolve: "Xử lý",
  task: "Đề bài",
  starter: "Code ban đầu",
  checks: "Điểm chấm",
  checksLead: "Kết quả khi chạy nguyên code ban đầu:",
  pass: "Đạt",
  fail: "Chưa đạt",
  next: {
    "review-pr": { title: "Làm bài thật", body: "Bài thật cho bạn đánh dấu dòng, chọn loại lỗi, rồi chấm theo danh sách lỗi đã cài. Tài khoản miễn phí được thử 1 bài.", guest: "Đăng ký để làm thử", member: "Mở danh sách Review PR" },
    "incident-labs": { title: "Làm sự cố thật", body: "Sự cố thật có biểu đồ, hơn nghìn dòng log và code để sửa rồi chạy kiểm tra. Tài khoản miễn phí được thử 1 bài.", guest: "Đăng ký để làm thử", member: "Mở danh sách sự cố" },
    "aws-labs": { title: "Chạy bài này", body: "Mỗi lượt chạy có một AWS giả lập mới, chấm trong vài chục giây. Không cần tài khoản AWS.", guest: "Đăng ký miễn phí để chạy", member: "Mở bài và chạy" },
  } satisfies Record<PracticeSample, { title: string; body: string; guest: string; member: string }>,
  other: "Xem các loại bài khác",
};
export type SampleStrings = typeof vi;

const en: SampleStrings = {
  back: "Practice",
  minutes: (n) => `About ${n} minutes`,
  open: "Sample, open to everyone",
  lead: {
    "review-pr": "Read the diff and look for bugs yourself first. Then open each comment and compare.",
    "incident-labs": "Read the alert, the numbers and the logs, then pick the root cause.",
    "aws-labs": "This is lab 1, readable without an account. Log in to run the script and get it graded; this lab is free.",
  },
  diff: "Changes in the PR",
  findings: (n) => `This PR has ${n} bugs`,
  findingsLead: "Write down what you see before opening them.",
  show: (n) => `Open bug ${n}`,
  hide: "Hide",
  lines: (from, to) => `Lines ${from}–${to}`,
  fix: "Fix",
  alert: "Alert",
  metrics: "Metrics",
  metric: "Metric",
  logs: "Logs at the time",
  right: "Correct.",
  wrong: "Not quite.",
  resolve: "Resolution",
  task: "Task",
  starter: "Starter code",
  checks: "Checks",
  checksLead: "Result of running the starter code as is:",
  pass: "Passed",
  fail: "Not yet",
  next: {
    "review-pr": { title: "Do a real one", body: "In a real exercise you mark lines, pick the kind of bug, and get graded against the planted bugs. Free accounts can try 1.", guest: "Sign up to try one", member: "Open the Review PR list" },
    "incident-labs": { title: "Do a real incident", body: "A real incident has charts, over a thousand log lines, and code to fix and verify. Free accounts can try 1.", guest: "Sign up to try one", member: "Open the incident list" },
    "aws-labs": { title: "Run this lab", body: "Each run gets a fresh AWS emulator and is graded in well under a minute. No AWS account needed.", guest: "Sign up free to run it", member: "Open the lab and run it" },
  },
  other: "See the other exercise types",
};

export const sampleStrings = (locale: Locale): SampleStrings => (locale === "vi" ? vi : en);
