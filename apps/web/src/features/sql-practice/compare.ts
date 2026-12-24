// Chấm bài SQL: so kết quả của người học với kết quả đúng (tính sẵn từ lời giải lúc build, scripts/build-sql-practice.mjs).
// Hàm thuần, chạy được cả trong trình duyệt lẫn Node (script build và test import thẳng file .ts này, nên chỉ dùng cú pháp
// TypeScript "xoá được": không enum, không alias @/…).
//
// Luật so:
//   cột    cùng số cột và cùng tên (không phân biệt hoa thường); thứ tự cột tự xếp lại theo kết quả đúng.
//   giá trị mọi giá trị là chữ PostgreSQL trả về (kiểu text), NULL giữ là null; cột số (int, bigint, numeric, float…)
//          đưa về một dạng chung: 10 = 10.0 = 10.00, làm tròn 6 chữ số thập phân (AVG kiểu numeric và float8 khớp nhau).
//   dòng   bài không nói thứ tự thì so như đa tập (trùng dòng vẫn tính); bài có ORDER BY thì so từng vị trí.
export type Cell = string | null;
export type ResultSet = { columns: string[]; types: number[]; rows: Cell[][] };

export type Verdict =
  | { ok: true }
  | { ok: false; reason: "columns"; expected: string[]; actual: string[] }
  | { ok: false; reason: "rows"; missing: Cell[][]; extra: Cell[][] }
  | { ok: false; reason: "order"; firstMismatch: number };

// OID của các kiểu số trong pg_type: int2, int4, int8, oid, float4, float8, numeric, money không tính (có ký hiệu tiền).
const NUMERIC_TYPES = new Set([20, 21, 23, 26, 700, 701, 1700]);

export function isNumericType(typeId: number) {
  return NUMERIC_TYPES.has(typeId);
}

export function canonicalNumber(text: string) {
  const value = Number(text);
  if (!Number.isFinite(value)) return text;
  const fixed = value.toFixed(6).replace(/\.?0+$/, "");
  return fixed === "-0" ? "0" : fixed;
}

export function normalizeCell(value: Cell, typeId: number): Cell {
  if (value === null) return null;
  return isNumericType(typeId) ? canonicalNumber(value) : value;
}

export function normalizeRows(result: ResultSet): Cell[][] {
  return result.rows.map((row) => row.map((cell, index) => normalizeCell(cell, result.types[index] ?? 0)));
}

// Đưa cột của kết quả người học về đúng thứ tự cột của kết quả đúng (theo tên). Trả null khi bộ cột khác nhau.
export function alignColumns(expected: string[], actual: ResultSet): ResultSet | null {
  if (expected.length !== actual.columns.length) return null;
  const names = actual.columns.map((name) => name.toLowerCase());
  const used = new Set<number>();
  const order: number[] = [];
  for (const name of expected.map((column) => column.toLowerCase())) {
    const index = names.findIndex((candidate, position) => candidate === name && !used.has(position));
    if (index < 0) return null;
    used.add(index);
    order.push(index);
  }
  return { columns: order.map((index) => actual.columns[index]), types: order.map((index) => actual.types[index]), rows: actual.rows.map((row) => order.map((index) => row[index])) };
}

const keyOf = (row: Cell[]) => JSON.stringify(row);

// Dòng có ở bên này mà bên kia không có (tính cả số lần lặp).
function difference(left: Cell[][], right: Cell[][]) {
  const counts = new Map<string, number>();
  for (const row of right) counts.set(keyOf(row), (counts.get(keyOf(row)) ?? 0) + 1);
  const rest: Cell[][] = [];
  for (const row of left) {
    const key = keyOf(row);
    const count = counts.get(key) ?? 0;
    if (count > 0) counts.set(key, count - 1);
    else rest.push(row);
  }
  return rest;
}

// Kiểu của kết quả đúng thắng khi chuẩn hoá: người học viết COUNT(*) (bigint) còn lời giải ra numeric vẫn khớp,
// và ngược lại cột chữ "10.0" ở lời giải không bị coi là số chỉ vì người học trả về số.
export function compareResults(expected: ResultSet, actual: ResultSet, orderMatters: boolean): Verdict {
  const aligned = alignColumns(expected.columns, actual);
  if (!aligned) return { ok: false, reason: "columns", expected: expected.columns, actual: actual.columns };
  const types = expected.columns.map((_, index) => (isNumericType(expected.types[index]) || isNumericType(aligned.types[index]) ? 1700 : expected.types[index]));
  const want = normalizeRows({ ...expected, types });
  const got = normalizeRows({ ...aligned, types });
  const missing = difference(want, got);
  const extra = difference(got, want);
  if (missing.length || extra.length) return { ok: false, reason: "rows", missing, extra };
  if (orderMatters) {
    const index = want.findIndex((row, position) => keyOf(row) !== keyOf(got[position]));
    if (index >= 0) return { ok: false, reason: "order", firstMismatch: index };
  }
  return { ok: true };
}

// Dấu vân tay của một kết quả, để nhận ra một câu SQL sai hay gặp mà không gửi kết quả sai hay câu SQL đó tới trình duyệt.
// Hai kết quả compareResults coi là như nhau (tên cột hoa / thường, thứ tự cột, 10 = 10.00, thứ tự dòng khi bài không chấm)
// thì cùng dấu. null khi bộ cột khác đề.
export function resultFingerprint(expected: ResultSet, actual: ResultSet, orderMatters: boolean): string | null {
  const aligned = alignColumns(expected.columns, actual);
  if (!aligned) return null;
  const types = expected.types.map((type, index) => (isNumericType(type) || isNumericType(aligned.types[index]) ? 1700 : type));
  const rows = normalizeRows({ ...aligned, types }).map(keyOf);
  return hash(`${rows.length}\n${(orderMatters ? rows : rows.sort()).join("\n")}`);
}

// cyrb53: băm 53 bit, đủ để phân biệt vài chục kết quả, không cần crypto bất đồng bộ của trình duyệt.
function hash(text: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
