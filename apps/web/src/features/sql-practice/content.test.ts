import fs from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildSqlPractice, CATALOG_FILE, createSandbox, readExercises, readSeed, SAMPLES_FILE, SEED_FILE } from "../../../scripts/build-sql-practice.mjs";
import { compareResults, type ResultSet } from "./compare";
import { withSetup, type SqlOutcome } from "./run-sql";

// Bộ bài SQL (src/content/sql-practice) chạy thật trên PGlite: lời giải của mọi bài khớp kết quả đúng đã commit, câu SQL
// lỗi của bài "Sửa SQL của AI" không qua, các bẫy kinh điển nêu trong đề cũng không qua, và file sinh ra không cũ.
type Exercise = { slug: string; access: string; kind: string; orderMatters: boolean; solution: string; buggy: string | null };
type Sandbox = Awaited<ReturnType<typeof createSandbox>> & { run: (sql: string) => Promise<SqlOutcome> };

const exercises = readExercises() as Exercise[];
const committed = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8")) as { exercises: { slug: string; expected: ResultSet }[] };
const expectedOf = (slug: string) => committed.exercises.find((item) => item.slug === slug)!.expected;
let sandbox: Sandbox;

beforeAll(async () => {
  const base = await createSandbox(readSeed());
  // Mỗi câu SQL chạy trên một database mới từ cùng một bản dump nên kết quả luôn như nhau: nhớ lại thay vì chạy lần hai khi
  // dựng lại catalog ở cuối file.
  const seen = new Map<string, Promise<SqlOutcome>>();
  sandbox = {
    ...base,
    run(sql) {
      const outcome = seen.get(sql) ?? base.run(sql);
      seen.set(sql, outcome);
      return outcome;
    },
  };
}, 60_000);

async function verdict(slug: string, sql: string) {
  const exercise = exercises.find((item) => item.slug === slug)!;
  const outcome = await sandbox.run(sql);
  return outcome.ok ? compareResults(expectedOf(slug), outcome.result, exercise.orderMatters) : { ok: false as const, error: outcome.error.message };
}

describe("SQL practice content", () => {
  it("has about 20 exercises, about a quarter free, with 4+ fix-the-AI items", () => {
    expect(exercises.length).toBeGreaterThanOrEqual(18);
    const free = exercises.filter((item) => item.access === "free").length;
    expect(free / exercises.length).toBeGreaterThanOrEqual(0.2);
    expect(free / exercises.length).toBeLessThanOrEqual(0.3);
    expect(exercises.filter((item) => item.kind === "fix").length).toBeGreaterThanOrEqual(4);
  });

  it.each(exercises.map((item) => [item.slug, item] as const))("%s: the reference solution passes", async (slug, exercise) => {
    expect(await verdict(slug, exercise.solution)).toEqual({ ok: true });
  });

  it.each(exercises.filter((item) => item.buggy).map((item) => [item.slug, item] as const))("%s: the AI's buggy SQL fails", async (slug, exercise) => {
    expect((await verdict(slug, exercise.buggy!)).ok).toBe(false);
  });

  it.each([
    ["fix-ai-missing-country", "SELECT COUNT(*) AS total_users, COUNT(*) FILTER (WHERE country IS NULL) AS missing_country, ROUND(COUNT(*) FILTER (WHERE country IS NULL) * 100 / COUNT(*), 1) AS missing_pct FROM users"],
    ["idle-wallets-anti-join", "SELECT w.id AS wallet_id, w.user_id, w.currency FROM wallets w WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.wallet_id = w.id AND t.status = 'success' AND t.created_at BETWEEN '2026-11-01' AND '2026-11-30')"],
    ["never-referred-not-in-null", "SELECT id AS user_id, email FROM users WHERE id NOT IN (SELECT referred_by FROM users)"],
    ["deposits-left-join-trap", "SELECT u.id AS user_id, COALESCE(SUM(t.amount), 0) AS total_deposit FROM users u LEFT JOIN wallets w ON w.user_id = u.id LEFT JOIN transactions t ON t.wallet_id = w.id WHERE t.type = 'deposit' AND t.status = 'success' GROUP BY u.id"],
    ["wallet-count-per-user", "SELECT u.id AS user_id, u.email, COUNT(*) AS wallet_count FROM users u LEFT JOIN wallets w ON w.user_id = u.id GROUP BY u.id, u.email"],
    ["ordered-products-exists", "SELECT p.id AS product_id, p.name FROM products p JOIN order_items i ON i.product_id = p.id JOIN orders o ON o.id = i.order_id JOIN users u ON u.id = o.user_id WHERE o.status = 'paid' AND u.country = 'SG'"],
    ["keyset-page-2", "SELECT id, created_at, status FROM orders WHERE created_at < timestamptz '2026-10-24 08:00+00' ORDER BY created_at DESC, id DESC LIMIT 10"],
    ["top-2-products-per-category", "SELECT c.name AS category_name, p.name AS product_name, p.price, RANK() OVER (PARTITION BY c.id ORDER BY p.price DESC) AS rank FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active ORDER BY 1 LIMIT 2"],
    ["running-balance", "SELECT id, created_at, CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END AS signed_amount, SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) OVER (ORDER BY created_at) AS running_balance FROM transactions WHERE wallet_id = 21 AND status = 'success' ORDER BY created_at, id"],
    ["wallet-balance-drift", "SELECT w.id AS wallet_id, w.balance AS stored, l.computed, w.balance - l.computed AS diff FROM wallets w LEFT JOIN (SELECT wallet_id, SUM(CASE WHEN type IN ('deposit', 'transfer_in') THEN amount ELSE -amount END) AS computed FROM transactions WHERE status = 'success' GROUP BY wallet_id) l ON l.wallet_id = w.id WHERE w.balance <> l.computed"],
    ["active-day-streaks", "WITH islands AS (SELECT wallet_id, (created_at AT TIME ZONE 'UTC')::date AS day, (created_at AT TIME ZONE 'UTC')::date - (ROW_NUMBER() OVER (PARTITION BY wallet_id ORDER BY created_at))::int AS grp FROM transactions WHERE status = 'success') SELECT wallet_id, MIN(day) AS streak_start, MAX(day) AS streak_end, COUNT(*) AS days FROM islands GROUP BY wallet_id, grp HAVING COUNT(*) >= 2"],
  ])("%s: the classic trap fails", async (slug, sql) => {
    expect((await verdict(slug, sql)).ok).toBe(false);
  });

  it("the generated catalog and seed are up to date (run node scripts/build-sql-practice.mjs)", async () => {
    const { catalog, seed, samples } = await buildSqlPractice(undefined, sandbox);
    expect(JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"))).toEqual(catalog);
    expect(JSON.parse(fs.readFileSync(SEED_FILE, "utf8"))).toEqual(seed);
    expect(JSON.parse(fs.readFileSync(SAMPLES_FILE, "utf8"))).toEqual(samples);
  }, 120_000);
});

describe("PGlite sandbox", () => {
  it("gives every run a fresh database, so writes never leak", async () => {
    const dropped = await sandbox.run("DROP TABLE order_items; SELECT 1 AS done");
    expect(dropped.ok).toBe(true);
    const after = await sandbox.run("SELECT count(*) AS n FROM order_items");
    expect(after.ok && after.result.rows[0][0]).toBe("132");
  });

  it("reports PostgreSQL errors with a position", async () => {
    const outcome = await sandbox.run("SELECT * FROM nope");
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error).toMatchObject({ message: 'relation "nope" does not exist', position: 15, code: "42P01" });
  });

  it("grades the last statement that returns rows and returns values as PostgreSQL text", async () => {
    const outcome = await sandbox.run("CREATE TEMP TABLE t AS SELECT 1; SELECT 1.50::numeric AS n, date '2026-01-02' AS d, true AS b, NULL::int AS x");
    expect(outcome.ok && outcome.result.rows).toEqual([["1.50", "2026-01-02", "t", null]]);
  });

  it("runs a custom case's setup SQL before the query, and the error offset points back into the query", async () => {
    const custom = withSetup("INSERT INTO categories (id, name) VALUES (99, 'Test');", "SELECT count(*) AS n FROM categories");
    const outcome = await sandbox.run(custom.sql);
    expect(outcome.ok && outcome.result.rows[0][0]).toBe("9");
    const broken = withSetup("-- nothing", "SELECT * FROM nope");
    const failed = await sandbox.run(broken.sql);
    expect(!failed.ok && failed.error.position! - broken.offset).toBe(15);
    expect(withSetup("  ", "SELECT 1")).toEqual({ sql: "SELECT 1", offset: 0 });
  });
});
