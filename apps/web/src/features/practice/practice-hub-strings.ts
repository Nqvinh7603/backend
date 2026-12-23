import type { Locale } from "@/lib/i18n";
import type { HubRowKey } from "./practice-hub-model";

type Count = { total: number; free: number };
type Row = { title: string; what: string; time: string; free: (count: Count) => string };

const vi = {
  title: "Luyện tập",
  lead: "Bảy loại bài, xếp từ dễ đến khó. Chưa biết bắt đầu từ đâu thì làm lần lượt.",
  sample: "Mở bài mẫu",
  open: "Mở danh sách",
  count: (total: number) => `${total} bài`,
  all: (total: number) => `Xem cả ${total} bài`,
  specimen: { task: "Đề bài", sqlEmpty: "Viết truy vấn để có kết quả ở đây.", aiSays: "Lời của AI viết đoạn code này", pass: "Đạt", notYet: "Chưa đạt", firstLabs: "Các bài đầu tiên" },
  challenge: "Chỉ có vài phút?",
  challengeLink: "Làm thử thách hôm nay",
  rows: {
    simulations: { title: "Mô phỏng", what: "Bấm từng bước để xem request đi qua cache, queue và database.", time: "3–5 phút", free: (n) => `Miễn phí cả ${n.total}` },
    sql: { title: "SQL", what: "Viết câu truy vấn trên PostgreSQL chạy trong trình duyệt, chấm ngay.", time: "6–18 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    java: { title: "Java", what: "Viết một hàm hoặc sửa code AI viết sai, chạy qua test ẩn.", time: "8–30 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    aws: { title: "AWS lab", what: "Viết lệnh AWS CLI hoặc Terraform, chạy trên AWS giả lập.", time: "10–20 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    review: { title: "Review PR", what: "Đọc pull request do AI viết và tìm lỗi trước khi merge.", time: "6–15 phút", free: (n) => `${n.total} bài, thành viên miễn phí thử ${n.free} bài` },
    miniwallet: { title: "Dự án MiniWallet", what: "Tự dựng một ví điện tử trên máy bạn, từng bài một.", time: "Mỗi bài một buổi", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    incident: { title: "Sự cố production", what: "Đọc số đo và log, tìm nguyên nhân, sửa code rồi đóng sự cố.", time: "15–25 phút", free: (n) => `${n.total} bài, thành viên miễn phí thử ${n.free} bài` },
  } as Record<HubRowKey, Row>,
};
export type PracticeHubStrings = typeof vi;

const en: PracticeHubStrings = {
  title: "Practice",
  lead: "Seven kinds of exercise, easy to hard. Not sure where to start? Take them in order.",
  sample: "Open a sample",
  open: "Open the list",
  count: (total) => `${total} exercises`,
  all: (total) => `See all ${total}`,
  specimen: { task: "Task", sqlEmpty: "Write a query to fill this in.", aiSays: "What the AI said about this code", pass: "Passed", notYet: "Not yet", firstLabs: "The first labs" },
  challenge: "Only have a few minutes?",
  challengeLink: "Do today's challenge",
  rows: {
    simulations: { title: "Simulations", what: "Step through a request as it crosses a cache, a queue and a database.", time: "3–5 min", free: (n) => `All ${n.total} free` },
    sql: { title: "SQL", what: "Write queries on PostgreSQL running in your browser, graded on the spot.", time: "6–18 min", free: (n) => `${n.free} of ${n.total} free` },
    java: { title: "Java", what: "Write a method or fix code an AI got wrong, checked by hidden tests.", time: "8–30 min", free: (n) => `${n.free} of ${n.total} free` },
    aws: { title: "AWS lab", what: "Write AWS CLI commands or Terraform and run them on an AWS emulator.", time: "10–20 min", free: (n) => `${n.free} of ${n.total} free` },
    review: { title: "Review PR", what: "Read a pull request an AI wrote and find the bugs before merge.", time: "6–15 min", free: (n) => `${n.total} exercises, free members can try ${n.free}` },
    miniwallet: { title: "MiniWallet project", what: "Build an e-wallet on your own machine, one lab at a time.", time: "One sitting per lab", free: (n) => `${n.free} of ${n.total} free` },
    incident: { title: "Production incidents", what: "Read metrics and logs, find the cause, fix the code, close the incident.", time: "15–25 min", free: (n) => `${n.total} incidents, free members can try ${n.free}` },
  },
};

export const practiceHubStrings = (locale: Locale): PracticeHubStrings => (locale === "vi" ? vi : en);
