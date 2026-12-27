// Thử nhanh bài có máy chấm của các bài học (apps/api/src/main/resources/exercises/hoc-*), không cần Maven:
// lời giải qua mọi test, code mẫu biên dịch được và trượt ít nhất một test ẩn, đủ file và đủ khoá hai ngôn ngữ.
//   node scripts/learn/check-exercise.mjs [slug …]        --write  ghi lại mọi .out từ lời giải (rồi đọc lại bằng mắt)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../apps/api/src/main/resources/exercises");
const args = process.argv.slice(2);
const isWrite = args.includes("--write");
const only = args.filter((arg) => !arg.startsWith("--"));
const bin = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", name) : name);
const clean = (text) => text.split("\n").map((line) => line.trimEnd()).join("\n").trimEnd();
const problems = [];

for (const slug of readdirSync(ROOT).filter((name) => name.startsWith("hoc-") && (!only.length || only.includes(name))).sort()) {
  const dir = join(ROOT, slug);
  const bad = (text) => problems.push(`${slug}: ${text}`);
  const missing = ["exercise.properties", "statement.vi.md", "statement.en.md", "Main.java", "solution/Main.java", "examples/1.in", "hidden/1.in"].filter((name) => !existsSync(join(dir, name)));
  if (missing.length) {
    bad(`thiếu ${missing.join(", ")}`);
    continue;
  }
  const props = Object.fromEntries(readFileSync(join(dir, "exercise.properties"), "utf8").split("\n").filter((line) => /^[\w.]+=/.test(line)).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
  const inputs = (kind) => readdirSync(join(dir, kind)).filter((name) => name.endsWith(".in")).sort((a, b) => parseInt(a) - parseInt(b)).map((name) => ({ kind, number: parseInt(name), file: join(dir, kind, name), out: join(dir, kind, name.replace(".in", ".out")) }));
  const tests = [...inputs("examples"), ...inputs("hidden")];
  for (const key of ["title", "hint.1", "hint.2", ...inputs("hidden").map((test) => `hiddenNote.${test.number}`)]) for (const locale of ["vi", "en"]) if (!props[`${key}.${locale}`]) bad(`thiếu ${key}.${locale}`);
  for (const [key, value] of Object.entries(props)) if (key.startsWith("hiddenNote") && value.length > 200) bad(`${key} dài ${value.length} ký tự`);
  for (const [key, value] of Object.entries({ access: "free", difficulty: "easy", kind: "write" })) if (props[key] !== value) bad(`${key} phải là ${value}`);
  const verdicts = {};
  for (const which of ["Main.java", "solution/Main.java"]) {
    const tmp = mkdtempSync(join(tmpdir(), "hoc-"));
    const source = join(dir, which);
    if (!readFileSync(source, "utf8").includes("void main()")) bad(`${which} phải viết void main()`);
    const compiled = spawnSync(bin("javac"), ["-proc:none", "-implicit:none", "-encoding", "UTF-8", "-d", tmp, source], { encoding: "utf8" });
    if (compiled.status !== 0) bad(`${which} không biên dịch được\n${compiled.stderr}`);
    else
      verdicts[which] = tests.map((test) => {
        const run = spawnSync(bin("java"), ["-Xmx128m", "-Dstdout.encoding=UTF-8", "-Dstdin.encoding=UTF-8", "-Dfile.encoding=UTF-8", "-cp", tmp, "Main"], { input: readFileSync(test.file), encoding: "utf8", timeout: 5000 });
        if (isWrite && which.startsWith("solution") && run.status === 0) writeFileSync(test.out, run.stdout);
        const isRight = run.status === 0 && existsSync(test.out) && clean(run.stdout) === clean(readFileSync(test.out, "utf8"));
        if (!isRight && which.startsWith("solution")) bad(`lời giải trượt ${test.kind}/${test.number}\n${run.stdout}${run.stderr}`);
        return isRight;
      });
    rmSync(tmp, { recursive: true, force: true });
  }
  if (verdicts["Main.java"] && !tests.some((test, index) => test.kind === "hidden" && !verdicts["Main.java"][index])) bad("code mẫu qua hết test ẩn");
  console.log(`${slug}: ${tests.length} test`);
}
if (problems.length) {
  console.error(`\n${problems.length} lỗi:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Không có lỗi.");
