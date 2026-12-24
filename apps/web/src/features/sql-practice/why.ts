import type { Locale } from "@/lib/i18n";
import type { Cell } from "./compare";
import type { Diagnosis } from "./diagnose";

// Chữ cho "vì sao sai" của Luyện SQL: đọc từ phần lệch của kết quả (diagnose.ts) và từ mã lỗi của PostgreSQL.
// Lý do riêng của từng bài nằm ở src/content/sql-practice/exercises/<slug>.md (mistakes). `code` hiện dạng chữ code.
const cell = (value: Cell) => (value === null ? "NULL" : `\`${value}\``);
const list = (names: string[]) => names.map((name) => `\`${name}\``).join(", ");

const vi = {
  columns: ({ missing, extra }: Extract<Diagnosis, { kind: "columns" }>) =>
    [missing.length && `Thiếu cột ${list(missing)}.`, extra.length && `Thừa cột ${list(extra)}.`, missing.length ? "Tên cột phải đúng như đề, đặt bằng `AS`." : !extra.length && "Có cột bị trả về hai lần."].filter(Boolean).join(" "),
  empty: "Câu của bạn không ra dòng nào. Thường do một điều kiện không bao giờ đúng: `= NULL`, `NOT IN` với danh sách có NULL, hoặc hai điều kiện loại trừ nhau.",
  missing: "Dòng nào bạn trả về cũng đúng, chỉ bị thiếu. Thường do `WHERE` lọc quá tay, `JOIN` bỏ dòng không có cặp, hoặc so sánh với NULL.",
  missingNull: (column: string) => `Các dòng thiếu đều có \`${column}\` là NULL. \`JOIN\` thường và phép so sánh với NULL đều làm rơi những dòng này.`,
  missingZero: (column: string) => `Các dòng thiếu đều có \`${column}\` bằng 0. \`JOIN\` thường bỏ dòng không có cặp; \`LEFT JOIN\` thì giữ.`,
  repeated: "Dòng thừa là bản lặp của dòng đúng. `JOIN` nhân dòng khi một dòng khớp nhiều dòng bên kia: gộp trước khi `JOIN`, hoặc dùng `EXISTS`.",
  extra: "Đủ các dòng đúng, nhưng lọt thêm dòng khác. Thường do thiếu một điều kiện lọc, hoặc sai ở mốc biên (`>` với `>=`).",
  extraNull: (column: string) => `Các dòng thừa đều có \`${column}\` là NULL. Lọc bằng \`IS NOT NULL\`, hoặc đổi \`LEFT JOIN\` thành \`JOIN\`.`,
  extraZero: (column: string) => `Các dòng thừa đều có \`${column}\` bằng 0. Đề không lấy những dòng này.`,
  value: (column: string, yours: Cell, right: Cell) => `Chỉ cột \`${column}\` sai: có dòng bạn ra ${cell(yours)}, đúng là ${cell(right)}.`,
  trend: {
    bigger: "Số của bạn lớn hơn ở mọi dòng lệch, thường do `JOIN` nhân dòng hoặc cộng cả dòng đáng ra phải lọc.",
    smaller: "Số của bạn nhỏ hơn ở mọi dòng lệch, thường do lọc mất dòng, hoặc chia hai số nguyên nên mất phần lẻ.",
    yours_null: "Cộng hay so sánh với NULL thì ra NULL; `COALESCE` đổi NULL thành một giá trị.",
    right_null: "Chỗ này đề để NULL, không đổi thành giá trị khác.",
    mixed: "",
  },
  mixed: (matched: number) => (matched ? `${matched} dòng đã khớp, các dòng tô màu thì lệch. Lấy một dòng tô màu ở mỗi bảng rồi so từng cột.` : "Chưa dòng nào khớp. Lấy một dòng ở mỗi bảng rồi so từng cột để thấy cột nào lệch."),
  order: "Đủ dòng, đúng giá trị, chỉ sai thứ tự. Xem lại cột và chiều trong `ORDER BY`, cả cột phụ khi hai dòng bằng nhau.",
  reversed: "Đủ dòng, đúng giá trị, nhưng thứ tự ngược hẳn. Đổi `ASC` với `DESC` trong `ORDER BY`.",
};

const en: typeof vi = {
  columns: ({ missing, extra }) =>
    [missing.length && `Missing column ${list(missing)}.`, extra.length && `Extra column ${list(extra)}.`, missing.length ? "Column names must match the task; set them with `AS`." : !extra.length && "A column is returned twice."].filter(Boolean).join(" "),
  empty: "Your query returns no rows. Usually a condition that is never true: `= NULL`, `NOT IN` with a NULL in the list, or two conditions that exclude each other.",
  missing: "Every row you return is right, some are just missing. Usually `WHERE` filters too much, `JOIN` drops rows without a match, or a comparison with NULL.",
  missingNull: (column) => `Every missing row has \`${column}\` NULL. A plain \`JOIN\` and any comparison with NULL drop these rows.`,
  missingZero: (column) => `Every missing row has \`${column}\` equal to 0. A plain \`JOIN\` drops rows without a match; \`LEFT JOIN\` keeps them.`,
  repeated: "The extra rows repeat correct ones. `JOIN` multiplies rows when one row matches several on the other side: aggregate before the `JOIN`, or use `EXISTS`.",
  extra: "All the right rows are there, plus some others. Usually a missing filter, or the wrong side of a boundary (`>` or `>=`).",
  extraNull: (column) => `Every extra row has \`${column}\` NULL. Filter with \`IS NOT NULL\`, or turn \`LEFT JOIN\` into \`JOIN\`.`,
  extraZero: (column) => `Every extra row has \`${column}\` equal to 0. The task does not want these rows.`,
  value: (column, yours, right) => `Only column \`${column}\` is wrong: one row gives ${cell(yours)}, the correct value is ${cell(right)}.`,
  trend: {
    bigger: "Your number is larger on every row that differs, usually because `JOIN` multiplies rows or you add up rows that should be filtered out.",
    smaller: "Your number is smaller on every row that differs, usually because rows are filtered out, or an integer division drops the fraction.",
    yours_null: "Adding or comparing with NULL gives NULL; `COALESCE` turns NULL into a value.",
    right_null: "The task keeps NULL here instead of replacing it.",
    mixed: "",
  },
  mixed: (matched) => (matched ? `${matched} rows already match, the coloured ones do not. Take one coloured row from each table and compare column by column.` : "No row matches yet. Take one row from each table and compare column by column to find the one that differs."),
  order: "All rows and values are right, only the order is off. Check the columns and direction in `ORDER BY`, and the tie-breaker when two rows are equal.",
  reversed: "All rows and values are right, but in the opposite order. Swap `ASC` and `DESC` in `ORDER BY`.",
};

// Mã SQLSTATE hay gặp khi luyện viết SELECT (content.test.ts chạy thật từng mã trên PGlite).
const errors: Record<string, { vi: string; en: string }> = {
  "42601": {
    vi: "Sai cú pháp. Lỗi thường nằm ngay trước chỗ được chỉ: thiếu dấu phẩy, thiếu ngoặc, hoặc đặt sai thứ tự `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`.",
    en: "Syntax error. The mistake usually sits right before the marked spot: a missing comma or bracket, or `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY` in the wrong order.",
  },
  "42703": {
    vi: "Không có cột này ở chỗ bạn gọi. Xem lại tên ở phần Bảng dữ liệu. Tên đặt bằng `AS` trong `SELECT` chưa dùng được trong `WHERE`, vì `WHERE` chạy trước.",
    en: "There is no such column where you use it. Check the names under Tables. A name set with `AS` in `SELECT` cannot be used in `WHERE`, because `WHERE` runs first.",
  },
  "42P01": {
    vi: "Không có bảng này, hoặc bảng chưa nằm trong `FROM`. Bảng đã đặt tên tắt thì phải gọi bằng tên tắt đó.",
    en: "There is no such table, or it is not in `FROM`. A table with an alias must be called by that alias.",
  },
  "42702": { vi: "Nhiều bảng cùng có cột này. Ghi rõ bảng ở trước, ví dụ `o.id`.", en: "Several tables have this column. Put the table in front, such as `o.id`." },
  "42803": {
    vi: "Đã gộp nhóm thì cột trong `SELECT` phải nằm trong `GROUP BY` hoặc trong hàm gộp. `COUNT`, `SUM` cũng không dùng được trong `WHERE`: lọc theo nhóm thì dùng `HAVING`.",
    en: "Once rows are grouped, a column in `SELECT` must be in `GROUP BY` or inside an aggregate. `COUNT` and `SUM` cannot go in `WHERE` either: filter groups with `HAVING`.",
  },
  "42P20": {
    vi: "Window function tính sau `WHERE` nên không lọc thẳng được. Tính nó trong một CTE hay subquery, rồi lọc ở câu ngoài.",
    en: "Window functions run after `WHERE`, so you cannot filter on them directly. Compute them in a CTE or subquery, then filter outside.",
  },
  "42883": {
    vi: "Không có hàm hay phép tính nào nhận kiểu dữ liệu này. Hay gặp: so số với chữ, hoặc `ROUND(x, 2)` khi x là float, phải ép `x::numeric`.",
    en: "No function or operator takes these types. Common cases: comparing a number with text, or `ROUND(x, 2)` on a float, which needs `x::numeric`.",
  },
  "42804": {
    vi: "Hai chỗ phải cùng kiểu dữ liệu mà lại khác nhau, ví dụ các nhánh `CASE` trả về cả chữ lẫn số, hoặc `WHERE` nhận thứ không phải đúng / sai.",
    en: "Two places that must share a type do not, such as `CASE` branches returning both text and numbers, or a `WHERE` that is not true or false.",
  },
  "42P10": {
    vi: "`ORDER BY` gọi thứ không có trong `SELECT`. Với `SELECT DISTINCT` thì chỉ sắp được theo cột có trong `SELECT`.",
    en: "`ORDER BY` uses something that is not in `SELECT`. With `SELECT DISTINCT` you can only sort by selected columns.",
  },
  "42712": { vi: "Một bảng xuất hiện hai lần trong `FROM` với cùng tên. Đặt hai tên tắt khác nhau.", en: "One table appears twice in `FROM` under the same name. Give each its own alias." },
  "22P02": { vi: "Chữ này không đổi được sang kiểu của cột, ví dụ so cột số với `'abc'`.", en: "This text cannot be turned into the column's type, such as comparing a number column with `'abc'`." },
  "22007": { vi: "Ngày giờ sai định dạng. Viết dạng `'2026-12-24'` hoặc `'2026-12-24 08:00+07'`.", en: "The date is not in a valid format. Write `'2026-12-24'` or `'2026-12-24 08:00+07'`." },
  "22008": { vi: "Ngày này không có thật, ví dụ `'2026-11-31'`. Lấy hết tháng 11 thì dùng `< '2026-12-01'`.", en: "This date does not exist, such as `'2026-11-31'`. For all of November use `< '2026-12-01'`." },
  "22012": { vi: "Có dòng bị chia cho 0. Bọc mẫu số bằng `NULLIF(x, 0)` thì ra NULL thay vì lỗi.", en: "Some row divides by 0. Wrap the divisor in `NULLIF(x, 0)` to get NULL instead of an error." },
  "21000": { vi: "Subquery đặt sau dấu `=` trả về nhiều hơn một dòng. Dùng `IN`, hoặc gộp nó về một dòng.", en: "The subquery after `=` returns more than one row. Use `IN`, or reduce it to one row." },
};

export function whyDiagnosis(locale: Locale, diagnosis: Diagnosis): string {
  const text = locale === "vi" ? vi : en;
  switch (diagnosis.kind) {
    case "columns":
      return text.columns(diagnosis);
    case "empty":
      return text.empty;
    case "missing":
      return diagnosis.shared ? (diagnosis.shared.value === "null" ? text.missingNull : text.missingZero)(diagnosis.shared.column) : text.missing;
    case "repeated":
      return text.repeated;
    case "extra":
      return diagnosis.shared ? (diagnosis.shared.value === "null" ? text.extraNull : text.extraZero)(diagnosis.shared.column) : text.extra;
    case "value":
      return `${text.value(diagnosis.column, diagnosis.yours, diagnosis.right)} ${text.trend[diagnosis.trend]}`.trim();
    case "mixed":
      return text.mixed(diagnosis.matched);
    case "order":
      return diagnosis.isReversed ? text.reversed : text.order;
  }
}

export function whySqlError(locale: Locale, code: string | undefined): string | null {
  return (code && errors[code]?.[locale]) || null;
}
