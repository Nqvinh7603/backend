"use client";

import type { SqlOutcome } from "./run-sql";
import type { WorkerReply, WorkerRequest } from "./runner-protocol";

// Một worker PostgreSQL cho cả tab (chuyển sang bài khác không phải tải lại WASM). Tạo khi lần đầu cần, tức là chỉ trên
// trang bài SQL. Truy vấn chạy quá TIMEOUT_MS thì huỷ worker và lần sau dựng lại (mất ~1 s nạp dữ liệu mẫu).
export const TIMEOUT_MS = 5000;
const PREPARE_TIMEOUT_MS = 90_000;

export type RunReply = { kind: "result"; outcome: SqlOutcome; ms: number } | { kind: "timeout" } | { kind: "fatal"; message: string };

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const waiting = new Map<number, (reply: WorkerReply | { type: "timeout" }) => void>();

function spawn() {
  const created = new Worker(new URL("./sql.worker.ts", import.meta.url), { type: "module" });
  created.onmessage = (event: MessageEvent<WorkerReply>) => {
    const resolve = waiting.get(event.data.id);
    waiting.delete(event.data.id);
    resolve?.(event.data);
  };
  created.onerror = (event) => {
    event.preventDefault();
    kill(event.message || "worker error");
  };
  return created;
}

function kill(message: string) {
  worker?.terminate();
  worker = null;
  ready = null;
  for (const [id, resolve] of waiting) resolve({ type: "fatal", id, message });
  waiting.clear();
}

function send(request: WorkerRequest, timeoutMs: number) {
  worker ??= spawn();
  const target = worker;
  return new Promise<WorkerReply | { type: "timeout" }>((resolve) => {
    const timer = window.setTimeout(() => {
      waiting.delete(request.id);
      resolve({ type: "timeout" });
    }, timeoutMs);
    waiting.set(request.id, (reply) => {
      window.clearTimeout(timer);
      resolve(reply);
    });
    target.postMessage(request);
  });
}

// Tải WASM và nạp dữ liệu mẫu (gọi sớm khi trang mở để lần Chạy đầu nhanh). Lỗi thì lần sau thử lại từ đầu.
export function prepareDatabase(): Promise<void> {
  ready ??= send({ type: "prepare", id: nextId++ }, PREPARE_TIMEOUT_MS).then((reply) => {
    if (reply.type !== "ready") {
      kill(reply.type === "fatal" ? reply.message : "timeout");
      throw new Error(reply.type === "fatal" ? reply.message : "timeout");
    }
  });
  return ready;
}

export async function runQuery(sql: string, setup?: string): Promise<RunReply> {
  try {
    await prepareDatabase();
  } catch (cause) {
    return { kind: "fatal", message: cause instanceof Error ? cause.message : String(cause) };
  }
  const reply = await send({ type: "run", id: nextId++, sql, setup }, TIMEOUT_MS);
  if (reply.type === "timeout") {
    kill("timeout");
    return { kind: "timeout" };
  }
  if (reply.type === "fatal") return { kind: "fatal", message: reply.message };
  if (reply.type === "result") return { kind: "result", outcome: reply.outcome, ms: reply.ms };
  return { kind: "fatal", message: "unexpected reply" };
}
