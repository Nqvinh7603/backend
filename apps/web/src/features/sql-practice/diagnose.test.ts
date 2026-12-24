import { describe, expect, it } from "vitest";
import { compareResults, resultFingerprint, type Cell, type ResultSet, type Verdict } from "./compare";
import { diagnose } from "./diagnose";
import { whyDiagnosis } from "./why";

const TEXT = 25;
const INT = 23;
const NUMERIC = 1700;
const table = (rows: Cell[][], columns = ["name", "total"], types = [TEXT, NUMERIC]): ResultSet => ({ columns, types, rows });
const right = table([["An", "10"], ["Bình", "20"], ["Chi", "0"]]);

function why(actual: ResultSet, orderMatters = false, expected = right) {
  const verdict = compareResults(expected, actual, orderMatters);
  expect(verdict.ok).toBe(false);
  return diagnose(expected, actual, verdict as Exclude<Verdict, { ok: true }>);
}

describe("diagnose: what is wrong, read from the two results", () => {
  it("Given no rows at all, Then it says so", () => {
    expect(why(table([]))).toEqual({ kind: "empty" });
  });

  it("Given only right rows but fewer, Then it names what the missing ones share", () => {
    expect(why(table([["An", "10"], ["Bình", "20"]]))).toEqual({ kind: "missing", count: 1, shared: { column: "total", value: "zero" } });
    expect(why(table([["An", "10"], ["Chi", "0"]]))).toEqual({ kind: "missing", count: 1, shared: null });
    const withNull = table([["An", "10"], [null, "7"]]);
    expect(why(table([["An", "10"]]), false, withNull)).toEqual({ kind: "missing", count: 1, shared: { column: "name", value: "null" } });
  });

  it("Given right rows twice, Then it is a repeat; given other rows, Then they are extra", () => {
    expect(why(table([...right.rows, ["An", "10.00"]]))).toEqual({ kind: "repeated", count: 1 });
    expect(why(table([...right.rows, ["Dũng", "5"]]))).toEqual({ kind: "extra", count: 1, shared: null });
    expect(why(table([...right.rows, ["Dũng", null]]))).toEqual({ kind: "extra", count: 1, shared: { column: "total", value: "null" } });
  });

  it("Given one wrong column, Then it names the column, one example and which way it is off", () => {
    expect(why(table([["An", "20"], ["Bình", "60"], ["Chi", "0"]]))).toEqual({ kind: "value", column: "total", yours: "20", right: "10", trend: "bigger" });
    expect(why(table([["An", "9.5"], ["Bình", "19"], ["Chi", "0"]]))).toMatchObject({ column: "total", trend: "smaller" });
    expect(why(table([["An", "10"], ["Bình", "20"], ["Chi", null]]))).toMatchObject({ column: "total", yours: null, right: "0", trend: "yours_null" });
    expect(why(table([["An", "20"], ["Bình", "10"], ["Chi", "0"]]))).toMatchObject({ trend: "mixed" });
  });

  it("Given several wrong columns, Then it only counts the rows that match", () => {
    expect(why(table([["An", "10"], ["Bính", "21"], ["Chí", "1"]]))).toEqual({ kind: "mixed", matched: 1 });
  });

  it("Given other columns, Then it lists the missing and the extra ones", () => {
    expect(why(table([["An", "10"]], ["name", "sum"]))).toEqual({ kind: "columns", missing: ["total"], extra: ["sum"] });
    expect(why(table([["An", "10"]], ["Name", "TOTAL", "id"], [TEXT, INT, INT]))).toEqual({ kind: "columns", missing: [], extra: ["id"] });
  });

  it("Given the right rows in another order, Then it tells a reversed order from a wrong one", () => {
    expect(why(table([...right.rows].reverse()), true)).toEqual({ kind: "order", row: 1, isReversed: true });
    expect(why(table([right.rows[0], right.rows[2], right.rows[1]]), true)).toEqual({ kind: "order", row: 2, isReversed: false });
  });

  it("has a sentence in both languages for every kind", () => {
    const all = [table([]), table([["An", "10"], ["Bình", "20"]]), table([...right.rows, ["An", "10"]]), table([...right.rows, ["Dũng", "5"]]), table([["An", "20"], ["Bình", "60"], ["Chi", "0"]]), table([["An", "10"], ["Bính", "21"], ["Chí", "1"]]), table([["An", "10"]], ["name", "sum"])];
    for (const actual of all) for (const locale of ["vi", "en"] as const) expect(whyDiagnosis(locale, why(actual)).length).toBeGreaterThan(20);
    expect(whyDiagnosis("vi", why(table([["An", "20"], ["Bình", "60"], ["Chi", "0"]])))).toBe("Chỉ cột `total` sai: có dòng bạn ra `20`, đúng là `10`. Số của bạn lớn hơn ở mọi dòng lệch, thường do `JOIN` nhân dòng hoặc cộng cả dòng đáng ra phải lọc.");
  });
});

describe("resultFingerprint", () => {
  const same = table([["0", "Chi"], ["10.00", "An"], ["20", "Bình"]], ["TOTAL", "name"], [INT, TEXT]);

  it("is the same for results the grader treats as equal, whatever the column order, case or number format", () => {
    expect(compareResults(right, same, false).ok).toBe(true);
    expect(resultFingerprint(right, same, false)).toBe(resultFingerprint(right, right, false));
  });

  it("differs on any wrong value, repeated row or, when order is graded, order", () => {
    const base = resultFingerprint(right, right, false);
    expect(resultFingerprint(right, table([["An", "10"], ["Bình", "20"], ["Chi", null]]), false)).not.toBe(base);
    expect(resultFingerprint(right, table([...right.rows, ["An", "10"]]), false)).not.toBe(base);
    expect(resultFingerprint(right, table([...right.rows].reverse()), true)).not.toBe(resultFingerprint(right, right, true));
    expect(resultFingerprint(right, table([["An", "10"]], ["name", "sum"]), false)).toBeNull();
  });
});
