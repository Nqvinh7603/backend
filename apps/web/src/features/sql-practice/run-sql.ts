// Chạy một đoạn SQL trên PGlite và lấy kết quả dạng chữ (đúng như psql in ra), dùng chung cho Web Worker trong trình duyệt,
// script build (tính kết quả đúng) và test. Chỉ import kiểu, để file chạy được trong Node bằng type stripping.
import type { Cell, ResultSet } from "./compare";

type Field = { name: string; dataTypeID: number };
type ExecResult = { rows: Record<string, unknown>[] | unknown[][]; fields: Field[]; command?: string; rowCount?: number };
export type SqlDatabase = { exec(query: string, options?: { rowMode?: "array" | "object"; parsers?: Record<number, (value: string, typeId: number) => unknown> }): Promise<ExecResult[]> };

export type SqlError = { message: string; position?: number; hint?: string; detail?: string; code?: string };
// Câu INSERT / UPDATE / DELETE không trả bảng đã đổi bao nhiêu dòng.
export type SqlChange = { command: string; rows: number };
export type SqlOutcome = { ok: true; result: ResultSet; rowCount: number; truncated: boolean; statements: number } | { ok: false; error: SqlError; changes?: SqlChange[] };

// Mọi kiểu trả về nguyên chữ PostgreSQL ("10.50", "2026-10-01 08:00:00+00", "t"): không Date, không float JS.
// PGlite gộp bộ parse bằng spread ({...mặc định, ...của lần gọi}), nên phải liệt kê từng OID: mọi kiểu dựng sẵn có OID
// dưới 10000; kiểu người dùng tạo (≥ 16384) vốn không có bộ parse nên đã là chữ.
const identity = (value: string) => value;
const TEXT_PARSERS: Record<number, (value: string) => unknown> = Object.fromEntries(Array.from({ length: 10000 }, (_, oid) => [oid, identity]));

// Số dòng tối đa giữ lại để hiện và chấm. Kết quả đúng của mọi bài đều nhỏ hơn nhiều; nhiều hơn thì đằng nào cũng sai.
export const MAX_ROWS = 1000;

export async function runSql(db: SqlDatabase, sql: string, maxRows = MAX_ROWS): Promise<SqlOutcome> {
  if (!sql.trim()) return { ok: false, error: { message: "empty" } };
  try {
    const results = await db.exec(sql, { rowMode: "array", parsers: TEXT_PARSERS });
    // Nhiều câu lệnh thì chấm câu cuối cùng có trả cột (thường là SELECT sau vài câu chuẩn bị).
    const last = [...results].reverse().find((item) => item.fields.length > 0);
    if (!last) return { ok: false, error: { message: "no_result" }, changes: results.flatMap(({ command, rowCount }) => (command && rowCount !== undefined ? [{ command, rows: rowCount }] : [])) };
    const rows = (last.rows as unknown[][]).map((row) => row.map((cell) => (cell === null || cell === undefined ? null : String(cell))) as Cell[]);
    return {
      ok: true,
      result: { columns: last.fields.map((field) => field.name), types: last.fields.map((field) => field.dataTypeID), rows: rows.slice(0, maxRows) },
      rowCount: rows.length,
      truncated: rows.length > maxRows,
      statements: results.length,
    };
  } catch (cause) {
    const error = cause as Partial<SqlError> & { message?: string };
    return { ok: false, error: { message: error.message ?? String(cause), position: error.position ? Number(error.position) : undefined, hint: error.hint || undefined, detail: error.detail || undefined, code: error.code || undefined } };
  }
}

// Vị trí lỗi của PostgreSQL là chỉ số ký tự (tính từ 1) trong câu SQL: đổi sang dòng / cột cho người đọc.
export function lineColumn(source: string, position: number) {
  const before = source.slice(0, Math.max(0, position - 1)).split("\n");
  return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
}

// Ghép SQL chuẩn bị của case tự thêm trước truy vấn (cùng một lần chạy, trên bản sao mới của dữ liệu mẫu). offset = số ký tự
// đứng trước truy vấn, để đổi vị trí lỗi PostgreSQL về đúng dòng trong editor.
export function withSetup(setup: string, query: string) {
  if (!setup.trim()) return { sql: query, offset: 0 };
  const prefix = `${setup}\n;\n`;
  return { sql: prefix + query, offset: prefix.length };
}
