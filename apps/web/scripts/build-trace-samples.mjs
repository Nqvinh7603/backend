// Ghi sẵn dấu vết cho các ví dụ của trang "Chạy từng dòng" (/practice/trace/), để khách xem từng bước mà không cần chạy.
// Chạy lại sau khi sửa một file trong src/features/trace/samples/src hoặc sửa tracer (apps/api/src/main/java/com/vinhnq/tracer):
//   JAVA_HOME=<JDK 25> node scripts/build-trace-samples.mjs
// Biên dịch tracer rồi chạy từng ví dụ với đúng đầu vào mà sandbox đưa (số byte của mã nguồn, mã nguồn, stdin).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tracer = path.resolve(web, "../api/src/main/java/com/vinhnq/tracer");
const samples = path.join(web, "src/features/trace/samples");
const bin = (tool) => (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin", tool) : tool);

const classes = mkdtempSync(path.join(tmpdir(), "tracer-"));
try {
  execFileSync(bin("javac"), ["-d", classes, ...readdirSync(tracer).filter((file) => file.endsWith(".java")).map((file) => path.join(tracer, file))], { stdio: "inherit" });
  for (const file of readdirSync(path.join(samples, "src")).filter((name) => name.endsWith(".java")).sort()) {
    const name = file.slice(0, -".java".length);
    const code = readFileSync(path.join(samples, "src", file), "utf8");
    const stdinFile = path.join(samples, "src", `${name}.stdin`);
    const stdin = existsSync(stdinFile) ? readFileSync(stdinFile, "utf8") : "";
    const input = Buffer.concat([Buffer.from(`${Buffer.byteLength(code)}\n`), Buffer.from(code), Buffer.from(stdin)]);
    const trace = JSON.parse(execFileSync(bin("java"), ["-cp", classes, "com.vinhnq.tracer.Tracer"], { input, maxBuffer: 1 << 22 }).toString("utf8"));
    if (trace.status !== "done") throw new Error(`${file}: trace ended with status ${trace.status}`);
    writeFileSync(path.join(samples, `${name}.json`), `${JSON.stringify({ code, stdin, trace })}\n`);
    console.log(`${name}: ${trace.steps.length} steps`);
  }
} finally {
  rmSync(classes, { recursive: true, force: true });
}
