// So kết quả để tô chỗ sai trong tab "Kết quả": hàm thuần, không đụng giao diện.
//   diffLines        bài Java: so stdout với kết quả đúng từng dòng, đúng luật của Grader phía API (CRLF = LF, bỏ khoảng
//                    trắng cuối dòng và các dòng trống ở cuối). Chỉ để hiển thị; API mới là nơi chấm.
//   markResultRows   bài SQL: đánh dấu dòng nào của bạn thừa, dòng nào của kết quả đúng bị thiếu (hoặc lệch vị trí khi
//                    bài chấm thứ tự). Dùng cùng chuẩn hoá giá trị với compareResults (10 = 10.00).
import { alignColumns, isNumericType, normalizeRows, type Cell, type ResultSet } from "@/features/sql-practice/compare";

export type LineDiff = {
  line: number;
  expected: string | null;
  actual: string | null;
  same: boolean;
};

export function outputLines(output: string | null | undefined): string[] {
  if (!output) return [];
  const lines = output
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""));
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

export function diffLines(expected: string | null | undefined, actual: string | null | undefined) {
  const want = outputLines(expected);
  const got = outputLines(actual);
  const rows: LineDiff[] = [];
  for (let index = 0; index < Math.max(want.length, got.length); index++) {
    const left = index < want.length ? want[index] : null;
    const right = index < got.length ? got[index] : null;
    rows.push({
      line: index + 1,
      expected: left,
      actual: right,
      same: left === right,
    });
  }
  const first = rows.findIndex((row) => !row.same);
  return { rows, firstMismatch: first < 0 ? null : first + 1, same: first < 0 };
}

export type RowMarks = { actual: boolean[]; expected: boolean[] };

const keyOf = (row: Cell[]) => JSON.stringify(row);

// true = dòng đó lệch (thừa / thiếu / sai vị trí). Cột của bạn được xếp lại theo tên như lúc chấm; khác bộ cột thì không
// so được từng dòng: mọi dòng coi như lệch.
export function markResultRows(expected: ResultSet, actual: ResultSet, orderMatters: boolean): RowMarks {
  const aligned = alignColumns(expected.columns, actual);
  if (!aligned)
    return {
      actual: actual.rows.map(() => true),
      expected: expected.rows.map(() => true),
    };
  const types = expected.columns.map((_, index) => (isNumericType(expected.types[index]) || isNumericType(aligned.types[index]) ? 1700 : expected.types[index]));
  const want = normalizeRows({ ...expected, types });
  const got = normalizeRows({ ...aligned, types });
  if (orderMatters)
    return {
      actual: got.map((row, index) => keyOf(row) !== keyOf(want[index] ?? [])),
      expected: want.map((row, index) => keyOf(row) !== keyOf(got[index] ?? [])),
    };
  return { actual: unmatched(got, want), expected: unmatched(want, got) };
}

// Đa tập: mỗi dòng bên kia chỉ "khớp" được một lần.
function unmatched(left: Cell[][], right: Cell[][]) {
  const counts = new Map<string, number>();
  for (const row of right) counts.set(keyOf(row), (counts.get(keyOf(row)) ?? 0) + 1);
  return left.map((row) => {
    const count = counts.get(keyOf(row)) ?? 0;
    if (count === 0) return true;
    counts.set(keyOf(row), count - 1);
    return false;
  });
}
