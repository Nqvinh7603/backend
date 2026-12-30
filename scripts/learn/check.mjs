// Kiểm tra bài học (src/content/learn): chạy thật mọi khối `java run|trace|fails`, so với khối `output` ngay sau, kiểm tra
// khuôn bài, và ghi dữ liệu "Chạy từng dòng" vào src/content/learn/traces/<khoá>.json.
// Khối `sql run|fails` chạy trên PGlite (PostgreSQL thật, bản WASM của apps/web), cả bài dùng chung một database mới đã nạp
// so-chi-tieu.sql.
//   node scripts/learn/check.mjs                 mọi bài
//   node scripts/learn/check.mjs vong-lap-for    một bài (cả vi và en)
//   node scripts/learn/check.mjs --static        chỉ khuôn bài và file trace có đủ (CI, không cần JDK)
// Cần JDK 25: JAVA_HOME, hoặc `java` trong PATH.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { keyLineProblems } from "../key-line.mjs";
import { blocksOf, CLOSING, frontmatterOf, TEMPLATE, traceKey, wordsOf } from "./lesson.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../../src/content/learn");
const TRACES = join(ROOT, "traces");
const SAMPLE_SQL = join(ROOT, "so-chi-tieu.sql");
const PGLITE = "../../apps/web/node_modules/@electric-sql/pglite/dist/index.js";
const MAX_STEPS = 40;
const PROJECT_CLOSING = { vi: ["Làm thêm"], en: ["Go further", "Going further"] };
// OID của int8, int2, int4, oid, float4, float8, money, numeric.
const RIGHT_ALIGNED = new Set([20, 21, 23, 26, 700, 701, 790, 1700]);
const args = process.argv.slice(2);
const isStatic = args.includes("--static");
const only = args.filter((arg) => !arg.startsWith("--"));
const bin = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", name) : name);

const problems = [];
const used = new Set();
const slugs = readdirSync(join(ROOT, "vi")).filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3)).sort();
mkdirSync(TRACES, { recursive: true });

for (const slug of slugs) {
  if (only.length && !only.includes(slug)) continue;
  const pair = {};
  for (const locale of ["vi", "en"]) {
    const file = join(ROOT, locale, `${slug}.md`);
    const name = `${locale}/${slug}`;
    if (!existsSync(file)) {
      problems.push(`${name}: thiếu file`);
      continue;
    }
    const text = readFileSync(file, "utf8");
    const { data, body } = frontmatterOf(text);
    for (const key of ["title", "goal", "minutes"]) if (!data[key]) problems.push(`${name}: thiếu ${key}`);
    const headings = [...body.replace(/^```[\s\S]*?^```/gm, "").matchAll(/^## (.+)$/gm)].map((match) => match[1].trim());
    // Bài dự án và sổ ôn có khuôn riêng (README).
    const isProject = data.kind === "project" || data.kind === "sheet";
    const template = TEMPLATE[locale].filter((heading) => headings.includes(heading));
    if (template.length) problems.push(`${name}: đề mục khuôn cũ: ${template.join(" | ")}`);
    if (data.kind !== "sheet") for (const problem of keyLineProblems(body, CLOSING[locale].concat(PROJECT_CLOSING[locale]))) problems.push(`${name}: ${problem}`);
    if (!isProject) {
      const closing = CLOSING[locale].filter((heading) => headings.includes(heading));
      if (headings.slice(-closing.length).join("|") !== closing.join("|") || !closing.includes(CLOSING[locale][0])) problems.push(`${name}: ba mục cuối phải là ${CLOSING[locale].join(" | ")}`);
      const checks = (body.match(/^::::deep\[/gm) ?? []).length;
      if (checks !== 3) problems.push(`${name}: cần đúng 3 khối ::::deep, đang có ${checks}`);
    }
    const words = wordsOf(body);
    if (locale === "vi" && words > 1000) problems.push(`${name}: ${words} chữ, dài quá 1000`);
    if (/[—]|!\s|\p{Extended_Pictographic}/u.test(body.replace(/^```[\s\S]*?^```/gm, "").replace(/`[^`]*`/g, ""))) problems.push(`${name}: có gạch ngang dài, dấu chấm than hoặc emoji`);
    const blocks = blocksOf(body);
    pair[locale] = { headings: headings.length, code: blocks.map((block) => block.lang).join(","), body };
    blocks.forEach((block, index) => {
      if (block.lang !== "java" || !block.mode) return;
      const next = blocks[index + 1];
      const where = `${name}:${block.line}`;
      if (next?.lang !== "output") return void problems.push(`${where}: sau java ${block.mode} phải có khối output`);
      if (block.mode === "trace") used.add(traceKey(block));
      if (isStatic) {
        if (block.mode === "trace" && !existsSync(join(TRACES, `${traceKey(block)}.json`))) problems.push(`${where}: chưa có trace, chạy node scripts/learn/check.mjs ${slug}`);
        return;
      }
      runBlock(block, next.code, where);
    });
    await checkSql(blocks, name);
    console.log(`${name}: ${words} chữ, ${blocks.filter((block) => block.mode).length} khối chạy thật`);
  }
  if (pair.vi && pair.en && pair.vi.headings !== pair.en.headings) problems.push(`${slug}: vi và en khác số mục`);
  if (pair.vi && pair.en && pair.vi.code !== pair.en.code) problems.push(`${slug}: vi và en khác các khối code (${pair.vi.code} / ${pair.en.code})`);
}

// Trace không còn bài nào dùng thì xoá (chỉ khi chạy hết mọi bài).
if (!only.length && !isStatic) for (const name of readdirSync(TRACES)) if (!used.has(name.slice(0, -5))) rmSync(join(TRACES, name));

if (problems.length) {
  console.error(`\n${problems.length} lỗi:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log("Không có lỗi.");

function runBlock(block, expected, where) {
  const dir = mkdtempSync(join(tmpdir(), "learn-"));
  try {
    writeFileSync(join(dir, "Main.java"), block.code);
    writeFileSync(join(dir, "in"), block.stdin);
    const compiled = spawnSync(bin("javac"), ["-g", "-encoding", "UTF-8", "-d", join(dir, "out"), join(dir, "Main.java")], { encoding: "utf8" });
    if (block.mode === "fails") {
      let actual = compiled.stderr;
      if (compiled.status === 0) {
        const run = spawnSync(bin("java"), ["-Dstdout.encoding=UTF-8", "-Dstderr.encoding=UTF-8", "-cp", join(dir, "out"), "Main"], { input: block.stdin, encoding: "utf8", timeout: 20_000 });
        if (run.status === 0) return void problems.push(`${where}: khối fails lại chạy được`);
        actual = run.stdout + run.stderr;
      }
      const missing = expected.split("\n").filter((line) => line.trim() && !actual.includes(line.trim()));
      if (missing.length) problems.push(`${where}: thông báo thật không có dòng "${missing[0]}". Thật:\n${actual}`);
      return;
    }
    if (compiled.status !== 0) return void problems.push(`${where}: không biên dịch được\n${compiled.stderr}`);
    if (block.mode === "trace") {
      const json = JSON.parse(execFileSync(bin("java"), ["--add-modules", "jdk.jdi", join(HERE, "Trace.java"), join(dir, "out"), join(dir, "in"), String(MAX_STEPS * 3)], { encoding: "utf8", maxBuffer: 1 << 26, timeout: 60_000 }));
      if (json.error) return void problems.push(`${where}: ném lỗi\n${json.error}`);
      json.steps = visibleSteps(json.steps, block.code);
      if (json.steps.length > MAX_STEPS) return void problems.push(`${where}: hơn ${MAX_STEPS} bước, rút gọn ví dụ`);
      compare(json.out, expected, where);
      writeFileSync(join(TRACES, `${traceKey(block)}.json`), `${JSON.stringify(json.steps)}\n`);
      return;
    }
    const run = spawnSync(bin("java"), ["-Dstdout.encoding=UTF-8", "-Dstdin.encoding=UTF-8", "-cp", join(dir, "out"), "Main"], { input: block.stdin, encoding: "utf8", timeout: 20_000 });
    if (run.status !== 0) return void problems.push(`${where}: chạy lỗi\n${run.stderr}`);
    compare(run.stdout, expected, where);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Mọi khối `sql run|fails` của một bài, theo thứ tự, trong một database mới.
async function checkSql(blocks, name) {
  const sqlBlocks = blocks.map((block, index) => ({ block, next: blocks[index + 1], where: `${name}:${block.line}` })).filter(({ block }) => block.lang === "sql" && block.mode);
  for (const { block, next, where } of sqlBlocks) {
    if (block.mode === "trace") problems.push(`${where}: sql chỉ có run và fails`);
    if (next?.lang !== "output") problems.push(`${where}: sau sql ${block.mode} phải có khối output`);
  }
  if (isStatic || !sqlBlocks.length) return;
  const { PGlite, protocol } = await import(PGLITE);
  const db = await PGlite.create();
  try {
    await db.exec(readFileSync(SAMPLE_SQL, "utf8"));
    for (const { block, next, where } of sqlBlocks) {
      const { out, error } = await runPsql(db, protocol, block.code);
      if (block.mode === "run") {
        if (error) problems.push(`${where}: SQL lỗi\n${error}`);
        else compare(out, next?.code ?? "", where);
        continue;
      }
      if (!error) problems.push(`${where}: khối fails lại chạy được`);
      const missing = (next?.code ?? "").split("\n").filter((line) => line.trim() && !`${out}\n${error}`.includes(line.trim()));
      if (error && missing.length) problems.push(`${where}: thông báo thật không có dòng "${missing[0]}". Thật:\n${error}`);
    }
  } finally {
    await db.close();
  }
}

// Gửi từng câu lệnh như psql (dấu chấm phẩy ở cuối dòng là hết câu), dừng ở câu lỗi đầu tiên. Trả về chữ psql sẽ in, bỏ
// dòng "(n rows)"; sau mỗi bảng là một dòng trống.
async function runPsql(db, protocol, code) {
  let out = "";
  for (const statement of code.split(/(?<=;)[ \t]*(?:--[^\n]*)?\n/).filter((part) => part.replace(/--[^\n]*/g, "").trim())) {
    const { messages } = await db.execProtocol(protocol.serialize.query(statement), { throwOnError: false });
    let table = null;
    for (const message of messages) {
      if (message.name === "rowDescription") table = { fields: message.fields, rows: [] };
      else if (message.name === "dataRow") table.rows.push(message.fields.map((value) => value ?? ""));
      else if (message.name === "commandComplete") {
        out += table ? `${tableText(table)}\n\n` : `${message.text}\n`;
        if (table && !/^(SELECT|EXPLAIN|SHOW)/.test(message.text)) out += `${message.text}\n`;
        table = null;
      } else if (message.name === "error") {
        const extra = [["DETAIL", message.detail], ["HINT", message.hint]].filter(([, text]) => text).map(([label, text]) => `${label}:  ${text}`);
        return { out, error: [`${message.severity ?? "ERROR"}:  ${message.message}`, ...extra].join("\n") };
      }
    }
  }
  return { out, error: null };
}

// Kiểu số canh phải, còn lại canh trái, tên cột canh giữa: giống psql.
function tableText({ fields, rows }) {
  const width = (text) => [...text.normalize("NFC")].length;
  const widths = fields.map((field, index) => Math.max(width(field.name), ...rows.map((row) => width(row[index]))));
  const pad = (text, index, left) => " ".repeat(left) + text + " ".repeat(widths[index] - width(text) - left);
  const line = (cells) => cells.map((cell) => ` ${cell} `).join("|").trimEnd();
  return [
    line(fields.map((field, index) => pad(field.name, index, Math.floor((widths[index] - width(field.name)) / 2)))),
    widths.map((size) => "-".repeat(size + 2)).join("+"),
    ...rows.map((row) => line(row.map((value, index) => pad(value, index, RIGHT_ALIGNED.has(fields[index].dataTypeID) ? widths[index] - width(value) : 0)))),
  ].join("\n");
}

function compare(actual, expected, where) {
  const clean = (text) => text.split("\n").map((line) => line.trimEnd()).join("\n").trimEnd();
  if (clean(actual) !== clean(expected)) problems.push(`${where}: kết quả khác bài viết. Thật:\n${actual}`);
}

// Constructor không viết ra (class không có constructor, record) chạy ngay ở dòng khai báo class: với người mới đó là một bước nhảy
// khó hiểu và không có gì để xem, nên bỏ. Bỏ xong thì hai bước liền nhau có thể giống hệt nhau, chỉ giữ một.
function visibleSteps(steps, code) {
  const lines = code.split("\n");
  const kept = [];
  for (const step of steps) {
    if (/^[A-Z]\w*\(\)$/.test(step.frames.at(-1)?.name ?? "") && /\b(class|record|enum)\b/.test(lines[step.line - 1] ?? "")) continue;
    if (kept.length && JSON.stringify(kept.at(-1)) === JSON.stringify(step)) continue;
    kept.push(step);
  }
  return kept;
}
