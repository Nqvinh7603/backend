import type { SqlOutcome } from "./run-sql";

// Tin nhắn giữa trang và sql.worker.ts. setup: SQL chạy trước, riêng với câu của người học, nên vị trí lỗi và số dòng bị đổi chỉ tính câu đó.
export type WorkerRequest = { type: "prepare"; id: number } | { type: "run"; id: number; sql: string; setup?: string };
export type WorkerReply = { type: "ready"; id: number } | { type: "result"; id: number; outcome: SqlOutcome; ms: number } | { type: "fatal"; id: number; message: string };
