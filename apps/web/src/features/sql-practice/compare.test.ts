import { describe, expect, it } from "vitest";
import { canonicalNumber, compareResults, type ResultSet } from "./compare";
import { lineColumn } from "./run-sql";

const INT = 23;
const BIGINT = 20;
const NUMERIC = 1700;
const TEXT = 25;
const set = (columns: string[], types: number[], rows: (string | null)[][]): ResultSet => ({ columns, types, rows });

describe("compareResults", () => {
  const expected = set(["user_id", "total"], [INT, NUMERIC], [["1", "10.50"], ["2", "0"], ["3", null]]);

  it("Given the same rows in another order, When order does not matter, Then it passes", () => {
    expect(compareResults(expected, set(["user_id", "total"], [INT, NUMERIC], [["3", null], ["1", "10.50"], ["2", "0"]]), false)).toEqual({ ok: true });
  });

  it("Given the same rows in another order, When order matters, Then it fails at the first differing row", () => {
    expect(compareResults(expected, set(["user_id", "total"], [INT, NUMERIC], [["1", "10.50"], ["3", null], ["2", "0"]]), true)).toEqual({ ok: false, reason: "order", firstMismatch: 1 });
  });

  it("Given numbers with other scales or types (10.5 vs 10.50, bigint vs numeric), Then they are equal", () => {
    expect(compareResults(expected, set(["user_id", "total"], [BIGINT, NUMERIC], [["1", "10.5"], ["2", "0.00"], ["3", null]]), true)).toEqual({ ok: true });
  });

  it("Given averages with different precision, Then they match after rounding to 6 decimals", () => {
    const avg = set(["avg"], [NUMERIC], [["12.3333333333333333"]]);
    expect(compareResults(avg, set(["avg"], [701], [["12.333333333333334"]]), false).ok).toBe(true);
  });

  it("Given columns in another order with other case, Then they are aligned by name", () => {
    expect(compareResults(expected, set(["TOTAL", "User_Id"], [NUMERIC, INT], [["10.50", "1"], ["0", "2"], [null, "3"]]), true)).toEqual({ ok: true });
  });

  it("Given a missing or renamed column, Then it fails on columns", () => {
    expect(compareResults(expected, set(["user_id", "sum"], [INT, NUMERIC], [["1", "10.50"]]), false)).toEqual({ ok: false, reason: "columns", expected: ["user_id", "total"], actual: ["user_id", "sum"] });
    expect(compareResults(expected, set(["user_id"], [INT], [["1"]]), false).ok).toBe(false);
  });

  it("Given NULL where 0 is expected (missing COALESCE), Then the rows differ", () => {
    const verdict = compareResults(expected, set(["user_id", "total"], [INT, NUMERIC], [["1", "10.50"], ["2", null], ["3", null]]), false);
    expect(verdict).toEqual({ ok: false, reason: "rows", missing: [["2", "0"]], extra: [["2", null]] });
  });

  it("Given a duplicated row (fan-out), Then the duplicate shows as extra", () => {
    const verdict = compareResults(expected, set(["user_id", "total"], [INT, NUMERIC], [["1", "10.50"], ["1", "10.50"], ["2", "0"], ["3", null]]), false);
    expect(verdict).toEqual({ ok: false, reason: "rows", missing: [], extra: [["1", "10.5"]] });
  });

  it("Given an empty result, Then every expected row is missing", () => {
    const verdict = compareResults(expected, set(["user_id", "total"], [INT, NUMERIC], []), false);
    expect(verdict.ok === false && verdict.reason === "rows" && verdict.missing.length).toBe(3);
  });

  it("Given a text column that looks numeric in the solution, Then it is still compared as a number only when either side is numeric", () => {
    const text = set(["code"], [TEXT], [["007"]]);
    expect(compareResults(text, set(["code"], [TEXT], [["7"]]), false).ok).toBe(false);
  });
});

describe("canonicalNumber", () => {
  it.each([
    ["10.00", "10"],
    ["-0.00", "0"],
    ["1e3", "1000"],
    ["0.1000004", "0.1"],
    ["NaN", "NaN"],
  ])("%s → %s", (input, output) => expect(canonicalNumber(input)).toBe(output));
});

describe("lineColumn", () => {
  it("maps a 1-based PostgreSQL position to line and column", () => {
    expect(lineColumn("SELECT 1\nFROM nope", 15)).toEqual({ line: 2, column: 6 });
    expect(lineColumn("SELECT x", 8)).toEqual({ line: 1, column: 8 });
  });
});
