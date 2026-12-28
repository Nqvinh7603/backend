import type { Locale } from "@/lib/i18n";
import type { HubGroupKey, HubRowKey } from "./practice-hub-model";

type Count = { total: number; free: number };
type Row = { title: string; what: string; time: string; count: (count: Count) => string };

const vi = {
  title: "Luyện tập",
  lead: "Viết code, review code, làm dự án và xem mô phỏng hệ thống. Mới học thì nên bắt đầu với Java.",
  startGuest: "Làm bài Java đầu tiên",
  startMember: "Mở danh sách bài Java",
  sample: "Xem bài mẫu",
  // Chỉ hub-specimens.tsx dùng, trang Luyện tập không còn hiện khung xem mẫu: xoá cùng file đó.
  specimen: { task: "Đề bài", sqlEmpty: "Viết truy vấn để có kết quả ở đây.", pass: "Đạt", notYet: "Chưa đạt", firstLabs: "Các bài đầu tiên" },
  challenge: "Mỗi ngày có một câu trắc nghiệm hoặc một bài sửa code ngắn.",
  challengeLink: "Làm thử thách hôm nay",
  groups: { write: "Viết code", read: "Đọc và sửa code", build: "Dự án và hạ tầng", watch: "Mô phỏng" } as Record<HubGroupKey, string>,
  rows: {
    java: { title: "Java", what: "Viết hàm theo đề hoặc sửa đoạn code AI viết sai. Bài được chấm bằng test ẩn.", time: "5–40 phút mỗi bài", count: (n) => `${n.total} bài, ${n.free} bài miễn phí` },
    sql: { title: "SQL", what: "Viết truy vấn PostgreSQL trong trình duyệt, nộp là có kết quả.", time: "5–18 phút mỗi bài", count: (n) => `${n.total} bài, ${n.free} bài miễn phí` },
    review: { title: "Review PR", what: "Đọc pull request do AI viết và tìm lỗi trước khi merge.", time: "6–15 phút mỗi bài", count: (n) => `${n.total} bài, tài khoản miễn phí làm thử ${n.free} bài` },
    incident: { title: "Sự cố production", what: "Đọc số liệu và log để tìm nguyên nhân sự cố, rồi sửa code.", time: "15–25 phút mỗi bài", count: (n) => `${n.total} bài, tài khoản miễn phí làm thử ${n.free} bài` },
    miniwallet: { title: "Dự án MiniWallet", what: "Tự xây một ví điện tử trên máy của bạn, mỗi bài thêm một phần.", time: "Mỗi bài một buổi", count: (n) => `${n.total} bài, ${n.free} bài miễn phí` },
    aws: { title: "AWS lab", what: "Viết lệnh AWS CLI hoặc Terraform và chạy trên môi trường AWS giả lập.", time: "10–20 phút mỗi bài", count: (n) => `${n.total} bài, ${n.free} bài miễn phí` },
    simulations: { title: "Mô phỏng hệ thống", what: "Xem từng bước một request đi qua cache, queue và database.", time: "3–5 phút mỗi bài", count: (n) => `${n.total} bài, miễn phí tất cả` },
  } as Record<HubRowKey, Row>,
};
export type PracticeHubStrings = typeof vi;

const en: PracticeHubStrings = {
  title: "Practice",
  lead: "Write code, review code, build a project and step through system simulations. New to code? Start with Java.",
  startGuest: "Do the first Java exercise",
  startMember: "Open the Java exercises",
  sample: "See a sample",
  specimen: { task: "Task", sqlEmpty: "Write a query to fill this in.", pass: "Passed", notYet: "Not yet", firstLabs: "The first labs" },
  challenge: "There is one short quiz question or code fix every day.",
  challengeLink: "Do today's challenge",
  groups: { write: "Write code", read: "Read and fix code", build: "Project and infrastructure", watch: "Simulations" },
  rows: {
    java: { title: "Java", what: "Write a method to a spec, or fix code an AI got wrong. Hidden tests grade your work.", time: "5–40 min each", count: (n) => `${n.total} exercises, ${n.free} free` },
    sql: { title: "SQL", what: "Write PostgreSQL queries in your browser and see the result as soon as you submit.", time: "5–18 min each", count: (n) => `${n.total} exercises, ${n.free} free` },
    review: { title: "Review PR", what: "Read a pull request written by an AI and find the bugs before it is merged.", time: "6–15 min each", count: (n) => `${n.total} exercises, ${n.free} to try with a free account` },
    incident: { title: "Production incidents", what: "Read metrics and logs to find the cause of an incident, then fix the code.", time: "15–25 min each", count: (n) => `${n.total} incidents, ${n.free} to try with a free account` },
    miniwallet: { title: "MiniWallet project", what: "Build an e-wallet on your own machine, adding one part in each lab.", time: "One sitting per lab", count: (n) => `${n.total} labs, ${n.free} free` },
    aws: { title: "AWS lab", what: "Write AWS CLI commands or Terraform and run them on an AWS emulator.", time: "10–20 min each", count: (n) => `${n.total} labs, ${n.free} free` },
    simulations: { title: "System simulations", what: "Follow a request step by step through a cache, a queue and a database.", time: "3–5 min each", count: (n) => `${n.total} simulations, all free` },
  },
};

export const practiceHubStrings = (locale: Locale): PracticeHubStrings => (locale === "vi" ? vi : en);
