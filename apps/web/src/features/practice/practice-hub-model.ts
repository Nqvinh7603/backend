import type { PracticeSample } from "@/features/access/gate";

export type HubRowKey = "simulations" | "sql" | "java" | "trace" | "aws" | "review" | "miniwallet" | "incident";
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

export type HubGroupKey = "write" | "read" | "build" | "watch";

// Bốn nhóm theo việc phải làm (28/12/2026): tự viết code, đọc và sửa code người khác, dựng dự án và hạ tầng, xem mô phỏng. Java đứng đầu vì người mới bắt đầu ở đó.
export const HUB_GROUPS: { key: HubGroupKey; rows: HubRow[] }[] = [
  {
    key: "write",
    rows: [
      { key: "java", samplePath: "/practice/hoc-bang-cuu-chuong/", listPath: "/project/", isListOpen: true },
      { key: "sql", samplePath: "/practice/sql/wallet-count-per-user/", listPath: "/practice/sql/", isListOpen: true },
      // Chạy từng dòng: một trang, khách xem được các ví dụ đã ghi sẵn.
      { key: "trace", samplePath: "/practice/trace/", listPath: "/practice/trace/", isListOpen: true },
    ],
  },
  {
    key: "read",
    rows: [
      { key: "review", samplePath: samplePath("review-pr"), listPath: "/project/?tab=review-pr", isListOpen: false },
      { key: "incident", samplePath: samplePath("incident-labs"), listPath: "/project/?tab=incident-labs", isListOpen: false },
    ],
  },
  {
    key: "build",
    rows: [
      { key: "miniwallet", samplePath: "/project/ke-thua-dong-goi-va-da-hinh/", listPath: "/project/?tab=project#miniwallet", isListOpen: true },
      { key: "aws", samplePath: samplePath("aws-labs"), listPath: "/project/?tab=aws-labs", isListOpen: false },
    ],
  },
  { key: "watch", rows: [{ key: "simulations", samplePath: "/architecture/cache-aside/", listPath: "/architecture/", isListOpen: true }] },
];
export const HUB_ROWS: HubRow[] = HUB_GROUPS.flatMap((group) => group.rows);
