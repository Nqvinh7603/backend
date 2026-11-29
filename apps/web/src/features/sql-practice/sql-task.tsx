import { LockKeyhole, Wrench } from "lucide-react";
import { parseStatement, type Inline } from "@/features/coderun/statement";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { sqlStrings } from "./strings";
import type { SqlExerciseView, SqlTable } from "./types";

// Phần đề của trang bài SQL (dựng ở server): số bài, tên, độ khó / phút / loại, đề, có chấm thứ tự dòng hay không.
export function SqlTask({ locale, exercise, number, total }: { locale: Locale; exercise: SqlExerciseView; number: number; total: number }) {
  const text = sqlStrings(locale);
  return (
    <header>
      <p className="text-meta text-muted-foreground tabular-nums">{text.exerciseOf(number, total)}</p>
      <h1 className="mt-1 text-title-sm text-balance text-foreground sm:text-title">{exercise.title}</h1>
      <SqlMeta locale={locale} exercise={exercise} className="mt-3" />
      <h2 className="sr-only">{text.task}</h2>
      <div className="mt-5 space-y-3 text-lead text-foreground/90">
        {parseStatement(exercise.prompt).map((block, index) =>
          block.kind === "ul" ? (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{inlines(item)}</li>
              ))}
            </ul>
          ) : block.kind === "p" ? (
            <p key={index}>{inlines(block.inlines)}</p>
          ) : null,
        )}
      </div>
      <p className="mt-3 text-meta text-muted-foreground">{exercise.orderMatters ? text.orderMatters : text.orderFree}</p>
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
            <span key={bar} className={cn("w-1", bar === 1 ? "h-1.5" : bar === 2 ? "h-2.5" : "h-3.5", bar <= level ? "bg-primary" : "bg-border-strong")} />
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
      {exercise.access === "pro" && (
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          {text.pro}
        </span>
      )}
    </p>
  );
}

// Bảng dữ liệu mẫu: bảng dùng trong bài mở sẵn, bảng khác gập lại.
export function SqlSchema({ locale, tables, related }: { locale: Locale; tables: SqlTable[]; related: string[] }) {
  const text = sqlStrings(locale);
  const ordered = [...tables].sort((a, b) => Number(related.includes(b.name)) - Number(related.includes(a.name)));
  return (
    <section className="mt-6 border-t border-border pt-4" aria-labelledby="sql-schema">
      <h2 id="sql-schema" className="text-label text-muted-foreground">
        {text.schema}
      </h2>
      <p className="mt-1 text-desc text-muted-foreground">{text.schemaLead}</p>
      <div className="mt-3 divide-y divide-border border-y border-border">
        {ordered.map((table) => (
          <details key={table.name} open={related.includes(table.name)} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-2 hover:bg-item-hover">
              <span className="font-mono text-ui font-semibold text-foreground">{table.name}</span>
              {related.includes(table.name) && <span className="text-meta text-primary">{text.related}</span>}
              <span className="ml-auto text-meta text-muted-foreground tabular-nums">{text.rows(table.rows)}</span>
            </summary>
            <ul className="pb-2.5">
              {table.columns.map((column) => (
                <li key={column.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-0.5 pl-3 font-mono text-meta">
                  <span className="truncate text-foreground">{column.name}</span>
                  <span className="text-muted-foreground">
                    {column.type}
                    {column.nullable && <span className="ml-1.5 font-sans">{text.nullable}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}

function inlines(list: Inline[]) {
  return list.map((item, index) =>
    item.kind === "code" ? (
      <code key={index} className="bg-muted px-1 py-px font-mono text-[0.84em]">
        {item.value}
      </code>
    ) : item.kind === "strong" ? (
      <strong key={index}>{item.value}</strong>
    ) : item.kind === "em" ? (
      <em key={index}>{item.value}</em>
    ) : (
      <span key={index}>{item.value}</span>
    ),
  );
}
