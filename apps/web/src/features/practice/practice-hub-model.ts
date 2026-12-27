import type { PracticeSample } from "@/features/access/gate";

export type HubRowKey = "simulations" | "sql" | "java" | "aws" | "review" | "miniwallet" | "incident";
export type HubRow = {
  key: HubRowKey;
  // Một bài khách mở được ngay (bản xem trước của bài miễn phí, hoặc bài mẫu viết riêng).
  samplePath: string;
  listPath: string;
  // Khách xem được danh sách của loại này không (ba loại sau cổng thì không).
  isListOpen: boolean;
};
export type HubCounts = Record<HubRowKey, { total: number; free: number }>;

// Số bài API đang có của ba loại sau cổng (practice-hub.test.ts đối chiếu với apps/api/src/main/resources). free: AWS lab
// miễn phí; Review PR và sự cố không có bài miễn phí, thành viên thường được thử 1 bài.
export const API_COUNTS = { aws: { total: 10, free: 1 }, review: { total: 30, free: 1 }, incident: { total: 5, free: 1 } };

const samplePath = (kind: PracticeSample) => `/practice/sample/${kind}/`;

// Theo thứ tự học của Lộ trình (27/12/2026): Java, SQL, rồi mới tới cả hệ thống (mô phỏng), cấu hình, đọc code người khác, dựng cả dự án, rồi xử lý sự cố.
export const HUB_ROWS: HubRow[] = [
  { key: "java", samplePath: "/practice/hoc-bang-cuu-chuong/", listPath: "/project/", isListOpen: true },
  { key: "sql", samplePath: "/practice/sql/wallet-count-per-user/", listPath: "/practice/sql/", isListOpen: true },
  { key: "simulations", samplePath: "/architecture/cache-aside/", listPath: "/architecture/", isListOpen: true },
  { key: "aws", samplePath: samplePath("aws-labs"), listPath: "/project/?tab=aws-labs", isListOpen: false },
  { key: "review", samplePath: samplePath("review-pr"), listPath: "/project/?tab=review-pr", isListOpen: false },
  { key: "miniwallet", samplePath: "/project/ke-thua-dong-goi-va-da-hinh/", listPath: "/project/?tab=project#miniwallet", isListOpen: true },
  { key: "incident", samplePath: samplePath("incident-labs"), listPath: "/project/?tab=incident-labs", isListOpen: false },
];
