import type { CompletionContext, CompletionResult, CompletionSource } from "@codemirror/autocomplete";
import type { Locale } from "@/lib/i18n";
import { applying, info, insertion, type Suggestion } from "./suggest";

// Gợi ý SQL: bảng và cột thật của cửa hàng mẫu, bí danh và WITH đang gõ, hàm và từ khoá PostgreSQL.
// Cột có ở hai bảng đang nối thì chỉ gợi dạng có bí danh (o.id, u.id): viết trần là lỗi "column reference is ambiguous".
export type SqlTables = { name: string; columns: { name: string; type: string }[]; isMain?: boolean }[];

const KEYWORDS = "SELECT|DISTINCT|FROM|WHERE|GROUP BY|HAVING|ORDER BY|LIMIT|OFFSET|AS|ON|USING|JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|CROSS JOIN|LATERAL|AND|OR|NOT|IN|NOT IN|EXISTS|NOT EXISTS|BETWEEN|LIKE|ILIKE|IS NULL|IS NOT NULL|CASE|WHEN|THEN|ELSE|END|WITH|WITH RECURSIVE|UNION|UNION ALL|INTERSECT|EXCEPT|ASC|DESC|NULLS FIRST|NULLS LAST|OVER|PARTITION BY|ROWS BETWEEN|UNBOUNDED PRECEDING|CURRENT ROW|WITHIN GROUP|FILTER|INTERVAL|DATE|TRUE|FALSE|NULL|INSERT INTO|VALUES|UPDATE|SET|DELETE FROM|RETURNING|AT TIME ZONE".split("|");
const RESERVED = new Set(`${KEYWORDS.join(" ")} INNER OUTER LEFT RIGHT FULL CROSS NATURAL ONLY`.split(" "));

const FUNCTIONS: [string, string, string, string][] = [
  ["COUNT", "*", "đếm số dòng; COUNT(cột) bỏ qua NULL", "counts rows; COUNT(column) skips NULL"],
  ["SUM", "cột", "cộng lại", "adds up"],
  ["AVG", "cột", "trung bình, bỏ qua NULL", "average, skips NULL"],
  ["MIN", "cột", "nhỏ nhất", "smallest"],
  ["MAX", "cột", "lớn nhất", "largest"],
  ["ROUND", "số, chữ số", "làm tròn", "rounds a number"],
  ["COALESCE", "a, b", "giá trị đầu tiên khác NULL", "first value that is not NULL"],
  ["NULLIF", "a, b", "NULL khi a bằng b, hay dùng để tránh chia cho 0", "NULL when a equals b, avoids dividing by zero"],
  ["GREATEST", "a, b", "số lớn nhất trong một dòng", "largest value in one row"],
  ["LEAST", "a, b", "số nhỏ nhất trong một dòng", "smallest value in one row"],
  ["ABS", "số", "giá trị tuyệt đối", "absolute value"],
  ["DATE_TRUNC", "'month', thời điểm", "về đầu tháng, đầu ngày…", "start of the month, day and so on"],
  ["EXTRACT", "EPOCH FROM khoảng", "lấy một phần của thời gian", "one part of a time value"],
  ["TO_CHAR", "giá trị, 'YYYY-MM'", "đổi sang chữ theo mẫu", "format as text"],
  ["NOW", "", "thời điểm hiện tại", "current time"],
  ["AGE", "a, b", "khoảng cách giữa hai mốc", "time between two points"],
  ["GENERATE_SERIES", "từ, tới, bước", "sinh dãy số hoặc dãy ngày", "a series of numbers or dates"],
  ["ROW_NUMBER", "", "số thứ tự, không trùng", "position, never tied"],
  ["RANK", "", "thứ hạng, bằng nhau thì nhảy số: 1, 1, 3", "rank with gaps: 1, 1, 3"],
  ["DENSE_RANK", "", "thứ hạng, bằng nhau không nhảy số: 1, 1, 2", "rank without gaps: 1, 1, 2"],
  ["LAG", "cột", "giá trị ở dòng trước", "value from the previous row"],
  ["LEAD", "cột", "giá trị ở dòng sau", "value from the next row"],
  ["FIRST_VALUE", "cột", "giá trị đầu cửa sổ", "first value in the window"],
  ["NTILE", "n", "chia thành n nhóm đều nhau", "splits into n equal groups"],
  ["PERCENTILE_CONT", "0.5", "trung vị khi truyền 0.5, đi với WITHIN GROUP", "the median with 0.5, used with WITHIN GROUP"],
  ["STRING_AGG", "cột, ', '", "nối chữ của cả nhóm", "joins the text of a group"],
  ["ARRAY_AGG", "cột", "gom cả nhóm thành mảng", "collects a group into an array"],
  ["BOOL_OR", "điều kiện", "có ít nhất một dòng đúng", "true when any row is true"],
  ["BOOL_AND", "điều kiện", "mọi dòng đều đúng", "true when every row is true"],
  ["LOWER", "chữ", "thành chữ thường", "lower case"],
  ["UPPER", "chữ", "thành chữ hoa", "upper case"],
  ["LENGTH", "chữ", "số ký tự", "number of characters"],
  ["TRIM", "chữ", "bỏ khoảng trắng hai đầu", "removes spaces at both ends"],
  ["SUBSTRING", "chữ, từ, số ký tự", "cắt một đoạn chữ", "part of a text"],
  ["CONCAT", "a, b", "nối chữ, NULL coi như rỗng", "joins text, NULL counts as empty"],
  ["CAST", "giá trị AS kiểu", "đổi kiểu dữ liệu", "changes the data type"],
];
const EN_PARAMS: Record<string, string> = { cột: "column", số: "number", "chữ số": "digits", "thời điểm": "time", khoảng: "span", "giá trị": "value", từ: "from", tới: "to", bước: "step", "điều kiện": "condition", chữ: "text", "số ký tự": "length", kiểu: "type" };
const params = (text: string, locale: Locale) => (locale === "vi" ? text : text.split(", ").map((part) => EN_PARAMS[part] ?? part.replace("khoảng", "span").replace("giá trị", "value").replace("kiểu", "type")).join(", "));

const blank = (code: string) => code.replace(/--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:''|[^'])*(?:'|$)/g, (part) => part.replace(/[^\n]/g, part[0] === "'" ? "_" : " "));

type Column = { name: string; type: string };
type Source = { alias: string; table: string; columns: Column[] };

const splitTop = (text: string) => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    if (i === text.length || (text[i] === "," && depth === 0)) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  return parts;
};
const closing = (text: string, open: number) => {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) return i;
  }
  return text.length;
};

// Tên cột mà một SELECT trả về: phần trước FROM ngoài cùng, lấy bí danh hoặc tên cột trần.
function outputColumns(body: string): Column[] {
  const start = /^\s*select\s+(?:distinct\s+(?:on\s*\([^)]*\)\s*)?)?/i.exec(body);
  if (!start) return [];
  let end = body.length;
  let depth = 0;
  for (let i = start[0].length; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")") depth--;
    else if (depth === 0 && /^\sfrom\s/i.test(body.slice(i, i + 6))) {
      end = i;
      break;
    }
  }
  return splitTop(body.slice(start[0].length, end)).flatMap((part) => {
    const name = /(\w+)\s*$/.exec(part)?.[1];
    return name && !RESERVED.has(name.toUpperCase()) && !/^\d/.test(name) ? [{ name, type: "" }] : [];
  });
}

/** Các bảng đang dùng trong câu (kèm bí danh), và các bảng tạm trong WITH. */
export function readQuery(code: string, tables: SqlTables): { sources: Source[]; temporary: Source[] } {
  const text = blank(code);
  const temporary: Source[] = [];
  for (const match of text.matchAll(/(?:\bwith\s+(?:recursive\s+)?|,\s*)(\w+)\s*(?:\(([^()]*)\)\s*)?as\s+(?:(?:not\s+)?materialized\s+)?\(/gi)) {
    const open = match.index + match[0].length - 1;
    const columns = match[2] ? match[2].split(",").map((name) => ({ name: name.trim(), type: "" })) : outputColumns(text.slice(open + 1, closing(text, open)));
    temporary.push({ alias: match[1], table: match[1], columns });
  }
  const known = new Map<string, Column[]>([...tables.map((table): [string, Column[]] => [table.name, table.columns]), ...temporary.map((item): [string, Column[]] => [item.table.toLowerCase(), item.columns])]);
  const sources: Source[] = [];
  const add = (alias: string | undefined, table: string, columns: Column[]) => {
    const name = alias && !RESERVED.has(alias.toUpperCase()) ? alias : table;
    if (name && !sources.some((item) => item.alias === name)) sources.push({ alias: name, table, columns });
  };
  for (const match of text.matchAll(/(?:\b(?:from|join|update|into|lateral)\s+|,\s*)(?:(\w+)(?:\s+(?:as\s+)?(\w+))?|\()/gi)) {
    if (match[1]) {
      const columns = known.get(match[1].toLowerCase());
      if (columns) add(match[2], match[1], columns);
    } else if (!match[0].startsWith(",")) {
      const open = match.index + match[0].length - 1;
      const end = closing(text, open);
      const alias = /^\)\s*(?:as\s+)?(\w+)/i.exec(text.slice(end))?.[1];
      if (alias) add(alias, "", outputColumns(text.slice(open + 1, end)));
    }
  }
  return { sources, temporary };
}

const column = (item: Column, table: string, boost: number, label = item.name): Suggestion => ({ label, type: "column", detail: table || undefined, meta: item.type || undefined, boost, isPlain: true });
const short = (type: string) => type.replace("timestamp with time zone", "timestamptz").replace("timestamp without time zone", "timestamp").replace("character varying", "varchar").replace("double precision", "double");

export const sqlCompletions = (tables: SqlTables, locale: Locale): CompletionSource => {
  const schema = tables.map((table) => ({ name: table.name, isMain: table.isMain, columns: table.columns.map((item) => ({ name: item.name, type: short(item.type) })) }));
  const functions = FUNCTIONS.map(([name, args, vi, en]): Suggestion => ({
    label: name,
    type: "function",
    detail: `(${params(args, locale)})`,
    info: info([locale === "vi" ? vi : en]),
    boost: 5,
    apply: applying((state, from, to) => {
      const hasParens = state.sliceDoc(to, to + 1) === "(";
      const inner = name === "COUNT" ? "*" : "";
      return insertion(from, to, hasParens ? name : `${name}(${inner})`, hasParens || !args || inner ? 0 : 1);
    }),
  }));
  const keywords = KEYWORDS.map((label): Suggestion => ({ label, type: "keyword", isPlain: true }));
  const tableItems = (sources: Source[], boost: number) => [
    ...sources.map((item): Suggestion => ({ label: item.table, type: "table", meta: "WITH", boost: boost + 1, isPlain: true })),
    ...schema.map((table): Suggestion => ({ label: table.name, type: "table", detail: table.columns.length > 4 ? undefined : table.columns.map((item) => item.name).join(", "), boost: boost + (table.isMain ? 5 : 0), isPlain: true, info: info([table.columns.map((item) => item.name).join(", ")]) })),
  ];

  return (context: CompletionContext): CompletionResult | null => {
    const code = context.state.sliceDoc();
    const before = code.slice(0, context.pos);
    // Trong chuỗi hoặc chú thích: phần đã che khác phần gốc ở đúng ký tự cuối, hoặc dấu nháy còn mở.
    if (/^\s*--|--[^\n]*$/.test(before.slice(before.lastIndexOf("\n") + 1)) || (before.replace(/--[^\n]*/g, "").match(/'/g) ?? []).length % 2 === 1) return null;
    const word = /[A-Za-z_]\w*$/.exec(before)?.[0] ?? "";
    const from = context.pos - word.length;
    const lead = before.slice(0, from);

    const { sources, temporary } = readQuery(code, schema);
    const owner = /(\w+)\.$/.exec(lead)?.[1];
    if (owner) {
      const source = sources.find((item) => item.alias.toLowerCase() === owner.toLowerCase()) ?? [...temporary, ...schema.map((table) => ({ alias: table.name, table: table.name, columns: table.columns }))].find((item) => item.table.toLowerCase() === owner.toLowerCase());
      return source?.columns.length ? { from, options: source.columns.map((item, index) => column(item, "", 50 - index)), validFor: /^\w*$/ } : null;
    }
    if (/\d$/.test(lead) || (!word && !context.explicit)) return null;
    // Đang đặt bí danh (AS tong): không chen gợi ý vào.
    if (!context.explicit && /\bas\s+$/i.test(lead)) return null;
    if (/\b(?:from|join|update|into)\s+$/i.test(lead)) return { from, options: [...tableItems(temporary, 60), { label: "LATERAL", type: "keyword", isPlain: true } as Suggestion], validFor: /^\w*$/ };

    // Chưa có FROM: vẫn gợi cột của các bảng dùng trong bài.
    const scope = sources;
    const count = new Map<string, number>();
    for (const source of scope) for (const item of source.columns) count.set(item.name, (count.get(item.name) ?? 0) + 1);
    const columns = scope.flatMap((source) => source.columns.map((item) => ((count.get(item.name) ?? 0) > 1 ? column(item, source.table === source.alias ? "" : source.table, 45, `${source.alias}.${item.name}`) : column(item, source.table, 50))));
    if (scope.length === 0) {
      const seen = new Set<string>();
      for (const table of schema.filter((item) => item.isMain)) {
        for (const item of table.columns) {
          if (seen.has(item.name)) continue;
          seen.add(item.name);
          columns.push(column(item, table.name, 30));
        }
      }
    }
    const aliases = scope.filter((item) => item.alias !== item.table).map((item): Suggestion => ({ label: item.alias, type: "table", detail: item.table || undefined, boost: 40, isPlain: true }));
    return { from, options: [...columns, ...aliases, ...functions, ...keywords, ...tableItems(temporary, 10)], validFor: /^\w*$/ };
  };
};
