/// <reference lib="webworker" />
// PostgreSQL (PGlite, WASM) chạy trong Web Worker: truy vấn chạy lâu không làm đơ tab, và trang dừng được nó bằng cách
// huỷ cả worker (PGlite không có statement_timeout thật: nó chạy một luồng, không có tín hiệu hẹn giờ).
// Dữ liệu mẫu nạp một lần rồi dump; mỗi lần chạy là một DB mới dựng từ bản dump, nên câu DROP / UPDATE không lan sang lần sau.
import { PGlite } from "@electric-sql/pglite";
import { runSql } from "./run-sql";
import seed from "./seed.generated.json";
import type { WorkerReply, WorkerRequest } from "./runner-protocol";

let pristine: Promise<File | Blob> | null = null;

function prepare() {
  pristine ??= (async () => {
    const db = await PGlite.create();
    await db.exec(seed.sql);
    const dump = await db.dumpDataDir("none");
    await db.close();
    return dump;
  })();
  return pristine;
}

const reply = (message: WorkerReply) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message);

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const dump = await prepare();
    if (request.type === "prepare") return reply({ type: "ready", id: request.id });
    const db = await PGlite.create({ loadDataDir: dump });
    try {
      if (request.setup) await db.exec(request.setup);
      const started = performance.now();
      const outcome = await runSql(db, request.sql);
      reply({ type: "result", id: request.id, outcome, ms: Math.round(performance.now() - started) });
    } finally {
      await db.close();
    }
  } catch (cause) {
    pristine = null;
    reply({ type: "fatal", id: request.id, message: cause instanceof Error ? cause.message : String(cause) });
  }
};
