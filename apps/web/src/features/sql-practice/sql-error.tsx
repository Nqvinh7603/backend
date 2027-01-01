import { VerdictLine, WhyWrong } from "@/features/coderun/workspace/parts";
import type { Locale } from "@/lib/i18n";
import { lineColumn, type SqlError } from "./run-sql";
import { sqlStrings } from "./strings";
import { whySqlError } from "./why";

export function errorText(locale: Locale, error: SqlError) {
  const text = sqlStrings(locale);
  if (error.message === "empty") return text.emptySql;
  if (error.message === "no_result") return text.noResult;
  return error.message;
}

const psqlText = ({ message, detail, hint }: SqlError) => [`ERROR: ${message}`, detail && `DETAIL: ${detail}`, hint && `HINT: ${hint}`].filter(Boolean).join("\n");

// Lỗi PostgreSQL của một lần chạy: câu lỗi gốc, dòng và cột trong câu của người học (offset = số ký tự của phần chuẩn bị đứng trước),
// gợi ý của PostgreSQL và lời giải nghĩa. isRaw: viết ERROR, DETAIL, HINT y như psql, cho bài học dạy đọc các dòng này. Dùng ở màn luyện SQL và khối SQL trong bài khoá học.
export function SqlErrorView({ locale, error, sql, offset = 0, isRaw = false }: { locale: Locale; error: SqlError; sql: string; offset?: number; isRaw?: boolean }) {
  const text = sqlStrings(locale);
  const inSetup = error.position !== undefined && error.position <= offset;
  const where = error.position && !inSetup ? lineColumn(sql.slice(offset), error.position - offset) : null;
  const why = whySqlError(locale, error.code);
  return (
    <div className="space-y-1.5">
      <VerdictLine tone="fail" title={inSetup ? text.setupError : text.error} />
      <p className="rounded-lg bg-destructive/5 px-3 py-2 font-mono text-ui break-words whitespace-pre-line text-destructive">{isRaw ? psqlText(error) : errorText(locale, error)}</p>
      {where && <p className="text-meta text-muted-foreground">{text.position(where.line, where.column)}</p>}
      {!isRaw && error.detail && <p className="text-desc text-foreground">{`${text.detail}: ${error.detail}`}</p>}
      {!isRaw && error.hint && <p className="text-desc text-foreground">{`${text.hint}: ${error.hint}`}</p>}
      {why && <WhyWrong title={text.whyWrong} why={why} />}
    </div>
  );
}
