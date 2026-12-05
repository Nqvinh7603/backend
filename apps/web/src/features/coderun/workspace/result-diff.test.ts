import { describe, expect, it } from "vitest";
import type { ResultSet } from "@/features/sql-practice/compare";
import { diffLines, markResultRows, outputLines } from "./result-diff";

const INT = 23;
const TEXT = 25;
const NUMERIC = 1700;

describe("diffLines (Java output)", () => {
  it("given output that differs only in CRLF, trailing spaces and trailing blank lines, then it is the same", () => {
    expect(outputLines("a  \r\nb\r\n\n\n")).toEqual(["a", "b"]);
    expect(diffLines("a\nb\n", "a \r\nb\n\n").same).toBe(true);
  });

  it("given a wrong line, then that line is marked and the first mismatch is reported (1-based)", () => {
    const diff = diffLines("x 1\ny 2\nz 3", "x 1\ny 9\nz 3");
    expect(diff.same).toBe(false);
    expect(diff.firstMismatch).toBe(2);
    expect(diff.rows.map((row) => row.same)).toEqual([true, false, true]);
  });

  it("given missing or extra lines, then the shorter side shows null", () => {
    expect(diffLines("a\nb", "a").rows[1]).toEqual({
      line: 2,
      expected: "b",
      actual: null,
      same: false,
    });
    expect(diffLines("a", "a\nb").rows[1]).toEqual({
      line: 2,
      expected: null,
      actual: "b",
      same: false,
    });
    expect(diffLines(null, null)).toEqual({
      rows: [],
      firstMismatch: null,
      same: true,
    });
  });
});

describe("markResultRows (SQL grids)", () => {
  const expected: ResultSet = {
    columns: ["user_id", "total"],
    types: [INT, NUMERIC],
    rows: [
      ["1", "10.00"],
      ["2", "0"],
      ["3", "5.50"],
    ],
  };

  it("given the same rows in another order and numeric formatting, when order is free, then nothing is marked", () => {
    const actual: ResultSet = {
      columns: ["total", "USER_ID"],
      types: [NUMERIC, INT],
      rows: [
        ["5.5", "3"],
        ["10", "1"],
        ["0.00", "2"],
      ],
    };
    expect(markResultRows(expected, actual, false)).toEqual({
      actual: [false, false, false],
      expected: [false, false, false],
    });
  });

  it("given a missing and an extra row, then the extra actual row and the missing expected row are marked", () => {
    const actual: ResultSet = {
      columns: ["user_id", "total"],
      types: [INT, NUMERIC],
      rows: [
        ["1", "10"],
        ["3", "5.5"],
        ["4", "1"],
      ],
    };
    expect(markResultRows(expected, actual, false)).toEqual({
      actual: [false, false, true],
      expected: [false, true, false],
    });
  });

  it("given duplicates, then each expected row matches at most one actual row", () => {
    const actual: ResultSet = {
      columns: ["user_id", "total"],
      types: [INT, NUMERIC],
      rows: [
        ["1", "10"],
        ["1", "10"],
        ["2", "0"],
        ["3", "5.5"],
      ],
    };
    expect(markResultRows(expected, actual, false).actual).toEqual([false, true, false, false]);
  });

  it("given order matters and two rows are swapped, then both positions are marked on both sides", () => {
    const actual: ResultSet = {
      columns: ["user_id", "total"],
      types: [INT, NUMERIC],
      rows: [
        ["2", "0"],
        ["1", "10"],
        ["3", "5.5"],
      ],
    };
    expect(markResultRows(expected, actual, true)).toEqual({
      actual: [true, true, false],
      expected: [true, true, false],
    });
  });

  it("given different columns, then every row is marked", () => {
    const actual: ResultSet = { columns: ["id"], types: [TEXT], rows: [["1"]] };
    expect(markResultRows(expected, actual, false)).toEqual({
      actual: [true],
      expected: [true, true, true],
    });
  });
});
