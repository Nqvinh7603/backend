// Bài tập SQL (/practice/sql/): đọc nguồn ở src/content/sql-practice (schema.sql, seed.sql, exercises/<slug>.md),
// chạy lời giải của từng bài trên PGlite (PostgreSQL thật, bản WASM) và ghi:
//   src/features/sql-practice/server/catalog.generated.json  đề, gợi ý, lời giải, kết quả đúng (chỉ server đọc)
//   src/features/sql-practice/seed.generated.json             schema + dữ liệu mẫu cho Web Worker trong trình duyệt
//   src/features/sql-practice/server/samples.generated.json   vài dòng đầu của mỗi bảng (đề bài hiện dạng lưới)
// Sửa nội dung bài thì chạy lại: node scripts/build-sql-practice.mjs. Test sql-practice/content.test.ts báo khi file cũ.
//   --check  chỉ kiểm, không ghi (thoát 1 khi file đã cũ)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import matter from "gray-matter";
import { compareResults, resultFingerprint } from "../src/features/sql-practice/compare.ts";
import { runSql } from "../src/features/sql-practice/run-sql.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SOURCE_DIR = path.join(here, "../../../src/content/sql-practice");
const FEATURE_DIR = path.join(here, "../src/features/sql-practice");
export const CATALOG_FILE = path.join(FEATURE_DIR, "server/catalog.generated.json");
export const SEED_FILE = path.join(FEATURE_DIR, "seed.generated.json");
export const SAMPLES_FILE = path.join(FEATURE_DIR, "server/samples.generated.json");
// Số dòng mẫu mỗi bảng hiện trong đề (theo khoá chính tăng dần).
const SAMPLE_ROWS = 5;

const LANGS = ["vi", "en"];
const DIFFICULTIES = ["easy", "medium", "hard"];
// Mỗi bài có vài câu SQL sai hay gặp kèm lý do; "@buggy" là câu của AI ở bài "Sửa SQL của AI".
const MAX_WHY = 240;
const STARTER = { vi: "-- Viết truy vấn của bạn ở đây\n", en: "-- Write your query here\n" };

function fail(slug, message) {
  throw new Error(`sql-practice/${slug}: ${message}`);
}

function localized(slug, value, field) {
  for (const lang of LANGS) if (typeof value?.[lang] !== "string" || !value[lang].trim()) fail(slug, `${field}.${lang} is missing`);
  return { vi: value.vi.trim(), en: value.en.trim() };
}

export function readExercises(dir = SOURCE_DIR) {
  const files = fs.readdirSync(path.join(dir, "exercises")).filter((name) => name.endsWith(".md")).sort();
  const exercises = files.map((file) => {
    const slug = file.replace(/\.md$/, "");
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(slug, "slug must be kebab-case");
    const data = matter(fs.readFileSync(path.join(dir, "exercises", file), "utf8")).data;
    if (!Number.isInteger(data.order)) fail(slug, "order must be an integer");
    if (!DIFFICULTIES.includes(data.difficulty)) fail(slug, `difficulty must be one of ${DIFFICULTIES.join(", ")}`);
    if (!Number.isInteger(data.minutes) || data.minutes < 1) fail(slug, "minutes must be a positive integer");
    if (!["free", "pro", "pro_only"].includes(data.access)) fail(slug, "access must be free, pro or pro_only");
    if (data.kind !== "write" && data.kind !== "fix") fail(slug, "kind must be write or fix");
    if (typeof data.orderMatters !== "boolean") fail(slug, "orderMatters must be true or false");
    if (!Array.isArray(data.hints) || data.hints.length < 2 || data.hints.length > 3) fail(slug, "needs 2–3 hints");
    if (typeof data.solution !== "string" || !data.solution.trim()) fail(slug, "solution is missing");
    if (data.kind === "fix" && (typeof data.buggy !== "string" || !data.buggy.trim())) fail(slug, "a fix exercise needs the buggy SQL");
    if (data.kind === "write" && data.buggy) fail(slug, "only fix exercises have buggy SQL");
    if (!Array.isArray(data.mistakes) || data.mistakes.length < 2) fail(slug, "needs at least 2 common mistakes (sql + why)");
    if ((data.mistakes[0].sql === "@buggy") !== (data.kind === "fix")) fail(slug, "the first mistake of a fix exercise (and only there) is @buggy");
    return {
      slug,
      order: data.order,
      difficulty: data.difficulty,
      minutes: data.minutes,
      access: data.access,
      kind: data.kind,
      orderMatters: data.orderMatters,
      tables: Array.isArray(data.tables) ? data.tables.map(String) : [],
      title: localized(slug, data.title, "title"),
      prompt: localized(slug, data.prompt, "prompt"),
      hints: data.hints.map((hint, index) => localized(slug, hint, `hints[${index}]`)),
      explain: localized(slug, data.explain, "explain"),
      solution: data.solution.trim() + "\n",
      buggy: data.kind === "fix" ? data.buggy.trim() + "\n" : null,
      mistakes: data.mistakes.map((mistake, index) => {
        if (typeof mistake.sql !== "string" || !mistake.sql.trim()) fail(slug, `mistakes[${index}].sql is missing`);
        const why = localized(slug, mistake.why, `mistakes[${index}].why`);
        for (const lang of LANGS) if (why[lang].length > MAX_WHY) fail(slug, `mistakes[${index}].why.${lang} is longer than ${MAX_WHY} characters`);
        return { sql: mistake.sql === "@buggy" ? data.buggy.trim() : mistake.sql.trim(), why };
      }),
    };
  });
  const orders = new Set(exercises.map((item) => item.order));
  if (orders.size !== exercises.length) throw new Error("sql-practice: two exercises share an order");
  return exercises.sort((a, b) => a.order - b.order);
}

export function readSeed(dir = SOURCE_DIR) {
  return `${fs.readFileSync(path.join(dir, "schema.sql"), "utf8").trim()}\n\n${fs.readFileSync(path.join(dir, "seed.sql"), "utf8").trim()}\n`;
}

// Một DB mẫu dựng một lần; mỗi lần chạy là một bản sao mới từ thư mục dữ liệu đã dump (nhanh hơn initdb lại).
export async function createSandbox(seed) {
  const base = await PGlite.create();
  await base.exec(seed);
  const dump = await base.dumpDataDir("none");
  await base.close();
  return {
    async fresh() {
      return PGlite.create({ loadDataDir: dump });
    },
    async run(sql) {
      const db = await PGlite.create({ loadDataDir: dump });
      try {
        return await runSql(db, sql);
      } finally {
        await db.close();
      }
    },
  };
}

// Vài dòng đầu của mỗi bảng, dạng chữ như psql in ra (cùng runSql với lúc chấm), để đề bài hiện lưới dữ liệu mẫu.
async function sampleRows(sandbox, schema) {
  const samples = {};
  for (const table of schema) {
    const outcome = await sandbox.run(`SELECT * FROM ${table.name} ORDER BY 1 LIMIT ${SAMPLE_ROWS}`);
    if (!outcome.ok) throw new Error(`sql-practice: cannot sample ${table.name}: ${outcome.error.message}`);
    samples[table.name] = { columns: outcome.result.columns, rows: outcome.result.rows };
  }
  return samples;
}

// Chạy từng câu sai: phải ra bảng đúng cột nhưng sai kết quả, và không câu nào ra cùng kết quả với câu khác (người học trúng
// kết quả đó thì lý do phải rõ là của câu nào). Chỉ giữ dấu vân tay và lý do, không giữ câu SQL.
async function describeMistakes(sandbox, exercise, mistakes, expected) {
  const seen = new Map();
  for (const [index, mistake] of mistakes.entries()) {
    const outcome = await sandbox.run(mistake.sql);
    if (!outcome.ok) fail(exercise.slug, `mistakes[${index}] does not run: ${outcome.error.message}`);
    if (compareResults(expected, outcome.result, exercise.orderMatters).ok) fail(exercise.slug, `mistakes[${index}] gives the correct result`);
    const fingerprint = resultFingerprint(expected, outcome.result, exercise.orderMatters);
    if (!fingerprint) fail(exercise.slug, `mistakes[${index}] returns other columns than the task asks for`);
    if (seen.has(fingerprint)) fail(exercise.slug, `mistakes[${index}] gives the same result as mistakes[${seen.get(fingerprint)}]`);
    seen.set(fingerprint, index);
  }
  return [...seen].map(([fingerprint, index]) => ({ fingerprint, why: mistakes[index].why }));
}

async function describeSchema(sandbox, exercises) {
  const db = await sandbox.fresh();
  try {
    const columns = await db.query(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`,
    );
    const tables = new Map();
    for (const row of columns.rows) {
      if (!tables.has(row.table_name)) tables.set(row.table_name, { name: row.table_name, rows: 0, columns: [] });
      tables.get(row.table_name).columns.push({ name: row.column_name, type: row.data_type, nullable: row.is_nullable === "YES" });
    }
    for (const table of tables.values()) table.rows = Number((await db.query(`SELECT count(*)::int AS n FROM ${table.name}`)).rows[0].n);
    const order = ["users", "wallets", "transactions", "orders", "order_items", "products", "categories", "bank_lines", "shipments", "stock_moves", "bookings"];
    for (const exercise of exercises) for (const name of exercise.tables) if (!tables.has(name)) fail(exercise.slug, `unknown table ${name}`);
    return [...tables.values()].sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99));
  } finally {
    await db.close();
  }
}

// sandbox (tuỳ chọn): test đưa sandbox đã nhớ kết quả vào để không chạy lại cùng một câu SQL.
/** @param {string} [dir] @param {any} [sandbox] */
export async function buildSqlPractice(dir = SOURCE_DIR, sandbox = undefined) {
  const seed = readSeed(dir);
  const exercises = readExercises(dir);
  sandbox ??= await createSandbox(seed);
  const schema = await describeSchema(sandbox, exercises);
  const items = [];
  for (const exercise of exercises) {
    const outcome = await sandbox.run(exercise.solution);
    if (!outcome.ok) fail(exercise.slug, `solution fails: ${outcome.error.message}`);
    if (outcome.truncated) fail(exercise.slug, "solution returns too many rows");
    if (outcome.result.rows.length === 0) fail(exercise.slug, "solution returns no rows");
    if (exercise.buggy) {
      const buggy = await sandbox.run(exercise.buggy);
      if (buggy.ok && compareResults(outcome.result, buggy.result, exercise.orderMatters).ok) fail(exercise.slug, "the buggy SQL passes: it must not");
    }
    const { buggy, mistakes, ...rest } = exercise;
    items.push({ ...rest, starter: buggy ? { vi: buggy, en: buggy } : STARTER, expected: outcome.result, mistakes: await describeMistakes(sandbox, exercise, mistakes, outcome.result) });
  }
  return { catalog: { schema, exercises: items }, seed: { sql: seed }, samples: await sampleRows(sandbox, schema) };
}

const json = (value) => `${JSON.stringify(value, null, 1)}\n`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const isCheck = process.argv.includes("--check");
  const { catalog, seed, samples } = await buildSqlPractice();
  const outputs = [
    [CATALOG_FILE, json(catalog)],
    [SEED_FILE, json(seed)],
    [SAMPLES_FILE, json(samples)],
  ];
  let stale = 0;
  for (const [file, content] of outputs) {
    const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    if (current === content) continue;
    stale++;
    if (isCheck) console.error(`stale: ${path.relative(process.cwd(), file)}`);
    else fs.writeFileSync(file, content);
  }
  console.log(`${catalog.exercises.length} SQL exercises, ${isCheck ? (stale ? `${stale} stale file(s)` : "up to date") : `${stale} file(s) written`}`);
  if (isCheck && stale) process.exit(1);
}
