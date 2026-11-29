import type { SqlOutcome } from "./run-sql";

// Tin nhắn giữa trang và sql.worker.ts.
export type WorkerRequest = { type: "prepare"; id: number } | { type: "run"; id: number; sql: string };
export type WorkerReply = { type: "ready"; id: number } | { type: "result"; id: number; outcome: SqlOutcome; ms: number } | { type: "fatal"; id: number; message: string };
