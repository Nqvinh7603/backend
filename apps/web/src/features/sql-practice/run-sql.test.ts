import { beforeAll, expect, test } from "vitest";
import { createSandbox, readSeed } from "../../../scripts/build-sql-practice.mjs";
import type { SqlOutcome } from "./run-sql";

// Câu không trả bảng và các dòng DETAIL / HINT, chạy thật trên PGlite.
let sandbox: { run: (sql: string) => Promise<SqlOutcome> };
beforeAll(async () => {
  sandbox = (await createSandbox(readSeed())) as typeof sandbox;
});

test("Given statements that return no table, Then each one reports the rows it changed", async () => {
  expect(await sandbox.run("UPDATE products SET price = price + 1 WHERE id <= 2; DELETE FROM products WHERE id = -1;")).toMatchObject({ ok: false, error: { message: "no_result" }, changes: [{ command: "UPDATE", rows: 2 }, { command: "DELETE", rows: 0 }] });
  expect(await sandbox.run("CREATE TABLE t (id int)")).toMatchObject({ error: { message: "no_result" }, changes: [] });
});

test("Given a database error, Then the DETAIL and HINT lines are kept", async () => {
  expect(await sandbox.run("INSERT INTO products (id, category_id, name, price) VALUES (900, 99, 'x', 1)")).toMatchObject({ error: { detail: 'Key (category_id)=(99) is not present in table "categories".' } });
  const hint = await sandbox.run("SELECT user_ix FROM orders");
  expect(hint.ok ? "" : hint.error.hint).toContain("orders.user_id");
});
