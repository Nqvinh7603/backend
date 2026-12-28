import type { Locale } from "@/lib/i18n";
import type { HubRowKey } from "./practice-hub-model";

type Count = { total: number; free: number };
type Row = { title: string; what: string; time: string; free: (count: Count) => string };

const vi = {
  title: "Luyện tập",
  lead: "Đọc hiểu rồi vẫn phải tự gõ mới thành của mình. Bảy loại bài xếp từ dễ tới khó, bài Java đầu tiên mất khoảng 5 phút.",
  sample: "Mở bài mẫu",
  open: "Mở danh sách",
  count: (total: number) => `${total} bài`,
  all: (total: number) => `Xem cả ${total} bài`,
  specimen: { task: "Đề bài", sqlEmpty: "Viết truy vấn để có kết quả ở đây.", pass: "Đạt", notYet: "Chưa đạt", firstLabs: "Các bài đầu tiên" },
  challenge: "Chỉ có vài phút?",
  challengeLink: "Làm thử thách hôm nay",
  rows: {
    simulations: { title: "Mô phỏng", what: "Đi theo một request qua cache, queue và database, từng bước một. Tự nói bước sau trước khi bấm, nói trật chỗ nào là hổng chỗ đó.", time: "3–5 phút", free: (n) => `Miễn phí cả ${n.total}` },
    sql: { title: "SQL", what: "Viết câu SQL trên PostgreSQL thật, chạy ngay trong trình duyệt. Sai thì thấy ngay mình thiếu dòng nào, thừa dòng nào.", time: "5–18 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    java: { title: "Java", what: "Viết một hàm, hoặc sửa đoạn code AI viết trông rất ổn mà chạy sai. Máy chấm bằng test bạn không nhìn thấy.", time: "5–40 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    aws: { title: "AWS lab", what: "Gõ lệnh AWS CLI hoặc viết Terraform trên một AWS giả lập, nên làm sai cũng không mất tiền.", time: "10–20 phút", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    review: { title: "Review PR", what: "Test xanh, code gọn, mà vẫn có lỗi. Đọc pull request do AI viết và chỉ ra dòng nào không được merge.", time: "6–15 phút", free: (n) => `${n.total} bài, thành viên miễn phí thử ${n.free} bài` },
    miniwallet: { title: "Dự án MiniWallet", what: "Dựng một ví điện tử trên máy bạn, mỗi buổi thêm một phần, tới lúc chuyển được tiền mà không lệch đồng nào.", time: "Mỗi bài một buổi", free: (n) => `${n.free} trên ${n.total} bài miễn phí` },
    incident: { title: "Sự cố production", what: "Chuông báo kêu lúc nửa đêm. Đọc số đo và log để tìm nguyên nhân, sửa code, chạy kiểm chứng xong mới được đóng.", time: "15–25 phút", free: (n) => `${n.total} bài, thành viên miễn phí thử ${n.free} bài` },
  } as Record<HubRowKey, Row>,
};
export type PracticeHubStrings = typeof vi;

const en: PracticeHubStrings = {
  title: "Practice",
  lead: "You only own what you have typed yourself. Seven kinds of exercise from easy to hard; the first Java one takes about 5 minutes.",
  sample: "Open a sample",
  open: "Open the list",
  count: (total) => `${total} exercises`,
  all: (total) => `See all ${total}`,
  specimen: { task: "Task", sqlEmpty: "Write a query to fill this in.", pass: "Passed", notYet: "Not yet", firstLabs: "The first labs" },
  challenge: "Only have a few minutes?",
  challengeLink: "Do today's challenge",
  rows: {
    simulations: { title: "Simulations", what: "Follow one request through a cache, a queue and a database, step by step. Say the next step out loud before you click; where you miss is where the gap is.", time: "3–5 min", free: (n) => `All ${n.total} free` },
    sql: { title: "SQL", what: "Write SQL on a real PostgreSQL running in your browser. When it is wrong, you see which rows are missing and which are extra.", time: "5–18 min", free: (n) => `${n.free} of ${n.total} free` },
    java: { title: "Java", what: "Write a method, or fix AI code that looks fine and is not. Tests you cannot see decide.", time: "5–40 min", free: (n) => `${n.free} of ${n.total} free` },
    aws: { title: "AWS lab", what: "Type AWS CLI commands or write Terraform against an AWS emulator, so a mistake costs nothing.", time: "10–20 min", free: (n) => `${n.free} of ${n.total} free` },
    review: { title: "Review PR", what: "The tests pass, the code is tidy, and there is still a bug. Read a pull request an AI wrote and point at the line that must not be merged.", time: "6–15 min", free: (n) => `${n.total} exercises, free members can try ${n.free}` },
    miniwallet: { title: "MiniWallet project", what: "Build an e-wallet on your own machine, one part per sitting, until money moves without a single unit going missing.", time: "One sitting per lab", free: (n) => `${n.free} of ${n.total} free` },
    incident: { title: "Production incidents", what: "The alert goes off at midnight. Find the cause in the metrics and logs, fix the code, and close it once the checks pass.", time: "15–25 min", free: (n) => `${n.total} incidents, free members can try ${n.free}` },
  },
};

export const practiceHubStrings = (locale: Locale): PracticeHubStrings => (locale === "vi" ? vi : en);
