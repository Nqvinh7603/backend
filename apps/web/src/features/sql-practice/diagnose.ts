import { alignColumns, isNumericType, normalizeRows, type Cell, type ResultSet, type Verdict } from "./compare";

// Đọc phần lệch giữa kết quả của người học và kết quả đúng để nói sai kiểu gì, khi không trúng câu sai hay gặp nào của bài
// (SqlCheck.mistakes). Chỉ nói điều nhìn thấy được từ hai bảng; nguyên nhân thì chữ ở why.ts ghi "thường do".
export type Diagnosis =
  | { kind: "columns"; missing: string[]; extra: string[] }
  // Không ra dòng nào.
  | { kind: "empty" }
  // Mọi dòng trả về đều đúng, chỉ thiếu. shared: cột mà mọi dòng thiếu cùng là NULL (hoặc cùng bằng 0), dòng trả về thì không.
  | { kind: "missing"; count: number; shared: { column: string; value: "null" | "zero" } | null }
  // Đủ dòng đúng, dòng thừa là bản lặp của dòng đúng.
  | { kind: "repeated"; count: number }
  | { kind: "extra"; count: number; shared: { column: string; value: "null" | "zero" } | null }
  // Dòng nào cũng có, chỉ một cột sai giá trị.
  | { kind: "value"; column: string; yours: Cell; right: Cell; trend: "bigger" | "smaller" | "yours_null" | "right_null" | "mixed" }
  | { kind: "mixed"; matched: number }
  | { kind: "order"; row: number; isReversed: boolean };

const keyOf = (row: Cell[]) => JSON.stringify(row);

export function diagnose(expected: ResultSet, actual: ResultSet, verdict: Exclude<Verdict, { ok: true }>): Diagnosis {
  if (verdict.reason === "columns") {
    const lower = (names: string[]) => names.map((name) => name.toLowerCase());
    const [want, got] = [lower(verdict.expected), lower(verdict.actual)];
    return { kind: "columns", missing: verdict.expected.filter((_, index) => !got.includes(want[index])), extra: verdict.actual.filter((_, index) => !want.includes(got[index])) };
  }
  const aligned = alignColumns(expected.columns, actual)!;
  const types = expected.types.map((type, index) => (isNumericType(type) || isNumericType(aligned.types[index]) ? 1700 : type));
  const want = normalizeRows({ ...expected, types });
  const got = normalizeRows({ ...aligned, types });
  if (verdict.reason === "order") {
    const reversed = [...want].reverse();
    return { kind: "order", row: verdict.firstMismatch + 1, isReversed: got.every((row, index) => keyOf(row) === keyOf(reversed[index])) };
  }
  const { missing, extra } = verdict;
  if (got.length === 0) return { kind: "empty" };
  if (extra.length === 0) return { kind: "missing", count: missing.length, shared: sharedValue(expected.columns, types, missing, got) };
  if (missing.length === 0) {
    const right = new Set(want.map(keyOf));
    if (extra.every((row) => right.has(keyOf(row)))) return { kind: "repeated", count: extra.length };
    return { kind: "extra", count: extra.length, shared: sharedValue(expected.columns, types, extra, want) };
  }
  return wrongColumn(expected.columns, types, missing, extra) ?? { kind: "mixed", matched: got.length - extra.length };
}

// Cột mà mọi dòng lệch cùng là NULL (hay cùng bằng 0) còn các dòng kia thì không dòng nào như vậy.
function sharedValue(columns: string[], types: number[], rows: Cell[][], others: Cell[][]) {
  for (const [index, column] of columns.entries()) {
    if (rows.every((row) => row[index] === null) && others.every((row) => row[index] !== null)) return { column, value: "null" as const };
    if (isNumericType(types[index]) && rows.every((row) => row[index] === "0") && others.every((row) => row[index] !== "0")) return { column, value: "zero" as const };
  }
  return null;
}

// Bỏ đúng một cột thì các dòng lệch hai bên khớp nhau hết: chỉ cột đó sai.
function wrongColumn(columns: string[], types: number[], missing: Cell[][], extra: Cell[][]): Diagnosis | null {
  if (columns.length < 2 || missing.length !== extra.length) return null;
  const without = (row: Cell[], column: number) => keyOf(row.filter((_, index) => index !== column));
  for (const [index, column] of columns.entries()) {
    const right = new Map<string, Cell[]>();
    for (const row of missing) right.set(without(row, index), [...(right.get(without(row, index)) ?? []), row[index]]);
    const pairs: [Cell, Cell][] = [];
    for (const row of extra) {
      const cells = right.get(without(row, index));
      if (!cells?.length) break;
      pairs.push([row[index], cells.shift()!]);
    }
    if (pairs.length !== extra.length) continue;
    const [yours, correct] = pairs[0];
    return { kind: "value", column, yours, right: correct, trend: trendOf(pairs, isNumericType(types[index])) };
  }
  return null;
}

function trendOf(pairs: [Cell, Cell][], isNumber: boolean) {
  if (pairs.every(([yours, right]) => yours === null && right !== null)) return "yours_null" as const;
  if (pairs.every(([yours, right]) => yours !== null && right === null)) return "right_null" as const;
  if (!isNumber || pairs.some(([yours, right]) => yours === null || right === null)) return "mixed" as const;
  if (pairs.every(([yours, right]) => Number(yours) > Number(right))) return "bigger" as const;
  if (pairs.every(([yours, right]) => Number(yours) < Number(right))) return "smaller" as const;
  return "mixed" as const;
}
