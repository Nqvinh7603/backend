import { projectPhases } from "@shared/data/project";

// Truy cập của từng bài dự án MiniWallet (/project/<lab>), như bài Luyện code:
//   free      mọi thành viên làm đủ (các bài nền tảng đầu tiên)
//   pro       Pro, hoặc thành viên dùng 1 lượt thử chạy code Pro (chung 3 lượt/ngày với bài Java và chấm SQL)
//   pro_only  bài khó nhất: chỉ Pro, không có lượt thử; khách và thành viên chỉ thấy tên, chặng và số bước
// Bài không có trong hai danh sách dưới đây là pro (đóng cửa khi nghi ngờ). Hàm thuần, proxy dùng được.
export type LabAccess = "free" | "pro" | "pro_only";

const FREE = new Set([
  "bat-bien-equals-hashcode-va-final",
  "ke-thua-dong-goi-va-da-hinh",
  "exception-trong-java",
  "generics-trong-java",
  "java-collections-ben-trong-jdk",
  "thiet-ke-rest-api-spring-boot",
  "ioc-va-dependency-injection",
  "wrapper-bigdecimal-va-string",
  "datetime-timezone-cho-backend",
]);

const PRO_ONLY = new Set([
  "sql-chay-the-nao-va-execution-plan",
  "distributed-transaction-saga-2pc-outbox",
  "su-co-cache-avalanche-breakdown-penetration",
  "kafka-vi-sao-nhanh-va-ben",
  "phan-tich-trade-off-nhu-senior",
  "sharding-chon-shard-key-va-resharding",
  "lap-lich-job-phan-tan-quartz-cluster",
]);

export function labAccess(slug: string): LabAccess {
  if (FREE.has(slug)) return "free";
  if (PRO_ONLY.has(slug)) return "pro_only";
  return "pro";
}

// Mọi bài trong lộ trình dự án (để test đếm tỉ lệ).
export const allLabSlugs = (): string[] => projectPhases.flatMap((phase) => phase.labs);
