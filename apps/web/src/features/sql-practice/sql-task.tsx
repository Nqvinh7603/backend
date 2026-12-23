import { ArrowDownUp, ChevronRight, LockKeyhole, Wrench } from "lucide-react";
import { StatementView } from "@/features/coderun/statement-view";
import { DataGrid } from "@/features/coderun/workspace/parts";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sqlStrings } from "./strings";
import type { SqlExerciseView, SqlSample, SqlTable } from "./types";

// Phần đề của bài SQL (dựng ở server, nằm trong tab Đề bài của màn làm bài): tên, độ khó / phút / loại, đề (có tiêu đề
// mục Yêu cầu / Đầu ra), rồi luật thứ tự dòng.
export function SqlTask({ locale, exercise }: { locale: Locale; exercise: SqlExerciseView }) {
  const text = sqlStrings(locale);
  return (
    <header>
      <h1 className="text-subhead text-balance text-foreground sm:text-heading">{exercise.title}</h1>
      <SqlMeta locale={locale} exercise={exercise} className="mt-2" />
      <h2 className="sr-only">{text.task}</h2>
      <StatementView markdown={exercise.prompt} className="mt-5 text-desc sm:text-lead" />
      <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-meta text-foreground">
        <ArrowDownUp className="size-3.5 text-muted-foreground" aria-hidden="true" />
        {exercise.orderMatters ? text.orderMatters : text.orderFree}
      </p>
    </header>
  );
}

// Một hàng nhỏ: độ khó (ba vạch như LevelMeter), phút, "Sửa SQL của AI", ổ khoá Pro. Không pill, không nối bằng "·".
export function SqlMeta({ locale, exercise, className }: { locale: Locale; exercise: Pick<SqlExerciseView, "difficulty" | "minutes" | "kind" | "access">; className?: string }) {
  const text = sqlStrings(locale);
  const level = { easy: 1, medium: 2, hard: 3 }[exercise.difficulty];
  return (
    <p className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground", className)}>
      <span className="inline-flex items-center gap-1.5">
        <span className="flex items-end gap-0.5" aria-hidden="true">
          {[1, 2, 3].map((bar) => (
            <span key={bar} className={cn("w-1 rounded-full", bar === 1 ? "h-1.5" : bar === 2 ? "h-2.5" : "h-3.5", bar <= level ? "bg-primary" : "bg-border-strong")} />
          ))}
        </span>
        <span className="font-medium text-foreground">{text.difficulty[exercise.difficulty]}</span>
      </span>
      <span className="tabular-nums">{text.minutes(exercise.minutes)}</span>
      {exercise.kind === "fix" && (
        <span className="inline-flex items-center gap-1">
          <Wrench className="size-3.5" aria-hidden="true" />
          {text.fix}
        </span>
      )}
      {exercise.access !== "free" && (
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          {exercise.access === "pro_only" ? text.proOnly : text.pro}
        </span>
      )}
    </p>
  );
}

// Bảng dữ liệu: bảng dùng trong bài mở sẵn (cột + kiểu dạng bảng gọn, rồi vài dòng mẫu dạng lưới), bảng khác gập lại.
export function SqlSchema({ locale, tables, related, samples }: { locale: Locale; tables: SqlTable[]; related: string[]; samples: Record<string, SqlSample> }) {
  const text = sqlStrings(locale);
  const ordered = [...tables].sort((a, b) => Number(related.includes(b.name)) - Number(related.includes(a.name)));
  return (
    <section className="mt-8" aria-labelledby="sql-schema">
      <h2 id="sql-schema" className="text-ui font-semibold text-foreground">
        {text.schema}
      </h2>
      <p className="mt-1 text-desc text-muted-foreground">{text.schemaLead}</p>
      <div className="mt-3 divide-y divide-border border-y border-border">
        {ordered.map((table) => (
          <details key={table.name} open={related.includes(table.name)} className="group">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 py-2 hover:bg-item-hover">
              <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
              <span className="font-mono text-ui font-semibold text-foreground">{table.name}</span>
              {related.includes(table.name) && <span className="text-meta text-primary">{text.related}</span>}
              <span className="ml-auto text-meta text-muted-foreground tabular-nums">{text.rows(table.rows)}</span>
            </summary>
            <div className="space-y-3 pb-4">
              <TableColumns locale={locale} table={table} />
              {samples[table.name] && <SampleGrid locale={locale} table={table} sample={samples[table.name]} />}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function TableColumns({ locale, table }: { locale: Locale; table: SqlTable }) {
  const text = sqlStrings(locale);
  return (
    <div className="max-w-md overflow-clip rounded-xl border border-border">
      <table className="w-full text-desc">
        <caption className="sr-only">{text.columnsOf(table.name)}</caption>
        <thead className="bg-muted">
          <tr>
            <th scope="col" className="px-3 py-1 text-left text-label text-muted-foreground">
              {text.column}
            </th>
            <th scope="col" className="px-3 py-1 text-left text-label text-muted-foreground">
              {text.type}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {table.columns.map((column) => (
            <tr key={column.name}>
              <td className="px-3 py-1 font-mono text-foreground">{column.name}</td>
              <td className="px-3 py-1 font-mono text-muted-foreground">
                {column.type}
                {column.nullable && <span className="ml-1.5 font-sans text-meta">{text.nullable}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Vài dòng đầu của bảng (theo khoá chính), cùng lưới với tab Kết quả.
export function SampleGrid({ locale, table, sample }: { locale: Locale; table: Pick<SqlTable, "name" | "rows">; sample: SqlSample }) {
  const text = sqlStrings(locale);
  return (
    <div>
      <p className="mb-1 text-meta text-muted-foreground tabular-nums">{text.sampleRows(sample.rows.length, table.rows)}</p>
      <DataGrid grid={sample} nullLabel={text.nullValue} maxHeight="max-h-56" caption={text.sampleOf(table.name)} />
    </div>
  );
}
