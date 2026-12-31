import type { Locale } from "@/lib/i18n";
import type { HubRowKey } from "./practice-hub-model";

// free: dòng nhỏ dưới con số (số bài miễn phí, hay số bài tài khoản miễn phí được làm thử).
type Row = { title: string; what: string; unit: string; free: (n: number) => string };

const vi = {
  title: "Luyện tập",
  lead: "Viết code, review code, làm dự án và xem mô phỏng hệ thống. Mới học thì nên bắt đầu với Java.",
  startGuest: "Làm bài Java đầu tiên",
  startMember: "Mở danh sách bài Java",
  sample: "Xem bài mẫu",
  challenge: "Mỗi ngày có một câu trắc nghiệm hoặc một bài sửa code ngắn.",
  challengeLink: "Làm thử thách hôm nay",
  rows: {
    java: { title: "Java", what: "Viết hàm theo đề, sửa code AI viết sai", unit: "bài", free: (n) => `${n} bài miễn phí` },
    sql: { title: "SQL", what: "Viết truy vấn PostgreSQL ngay trong trình duyệt", unit: "bài", free: (n) => `${n} bài miễn phí` },
    trace: { title: "Chạy từng dòng", what: "Dán code Java vào, xem từng bước chạy", unit: "ví dụ có sẵn", free: () => "Không cần tài khoản" },
    review: { title: "Review PR", what: "Đọc PR do AI viết, tìm lỗi trước khi merge", unit: "bài", free: (n) => `Làm thử ${n} bài` },
    incident: { title: "Sự cố production", what: "Đọc số liệu và log, tìm nguyên nhân rồi sửa", unit: "sự cố", free: (n) => `Làm thử ${n} bài` },
    miniwallet: { title: "Bài tập MiniWallet", what: "Mỗi bài một chủ đề, trên cùng một dự án ví", unit: "bài", free: (n) => `${n} bài miễn phí` },
    aws: { title: "AWS lab", what: "Gõ AWS CLI hoặc Terraform trên AWS giả lập", unit: "lab", free: (n) => `${n} lab miễn phí` },
    simulations: { title: "Mô phỏng hệ thống", what: "Xem request đi qua cache, queue và database", unit: "mô phỏng", free: () => "Miễn phí hết" },
  } as Record<HubRowKey, Row>,
};
export type PracticeHubStrings = typeof vi;

const en: PracticeHubStrings = {
  title: "Practice",
  lead: "Write code, review code, build a project and step through system simulations. New to code? Start with Java.",
  startGuest: "Do the first Java exercise",
  startMember: "Open the Java exercises",
  sample: "See a sample",
  challenge: "There is one short quiz question or code fix every day.",
  challengeLink: "Do today's challenge",
  rows: {
    java: { title: "Java", what: "Write a method to a spec, or fix code an AI got wrong", unit: "exercises", free: (n) => `${n} free` },
    sql: { title: "SQL", what: "Write PostgreSQL queries right in your browser", unit: "exercises", free: (n) => `${n} free` },
    trace: { title: "Step through code", what: "Paste your Java and watch it run one step at a time", unit: "examples", free: () => "No account needed" },
    review: { title: "Review PR", what: "Read a PR an AI wrote and find the bugs before merge", unit: "exercises", free: (n) => `Try ${n} for free` },
    incident: { title: "Production incidents", what: "Read metrics and logs, find the cause, fix the code", unit: "incidents", free: (n) => `Try ${n} for free` },
    miniwallet: { title: "MiniWallet labs", what: "One topic per lab, all on the same wallet project", unit: "labs", free: (n) => `${n} free` },
    aws: { title: "AWS lab", what: "Run AWS CLI or Terraform on an AWS emulator", unit: "labs", free: (n) => `${n} free` },
    simulations: { title: "System simulations", what: "Follow a request through a cache, a queue and a database", unit: "simulations", free: () => "All free" },
  },
};

export const practiceHubStrings = (locale: Locale): PracticeHubStrings => (locale === "vi" ? vi : en);
