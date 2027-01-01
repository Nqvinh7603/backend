"use client";

import { LoaderCircle, Pencil, Play, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import type { Diagnostic } from "@/features/coderun/api";
import type { SqlTables } from "@/features/coderun/completion/sql";
import type { JavaEditorHandle } from "@/features/coderun/java-editor";
import { DataGrid } from "@/features/coderun/workspace/parts";
import { lineColumn, type SqlChange, type SqlOutcome } from "@/features/sql-practice/run-sql";
import { prepareDatabase, runQuery, TIMEOUT_MS } from "@/features/sql-practice/runner";
import { SqlErrorView } from "@/features/sql-practice/sql-error";
import { sqlStrings } from "@/features/sql-practice/strings";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { courseStrings } from "./strings";
import "@/features/coderun/coderun.css";

const SqlEditor = dynamic(() => import("@/features/sql-practice/sql-editor").then((module) => module.SqlEditor), { ssr: false });

const MAX_SHOWN_ROWS = 200;
type Output = { kind: "done"; outcome: SqlOutcome; ms: number; sql: string } | { kind: "timeout" } | { kind: "fatal" };

// Phần chạy được của một khối :::sql (sql-block.ts), gắn vào HTML có sẵn của bài. PostgreSQL và ô soạn chỉ tải khi người học bấm
// Chạy, Sửa, hoặc bấm vào câu SQL. Mỗi lần chạy là một database mới: dữ liệu mẫu, phần chuẩn bị của khối, rồi câu này.
export function SqlRunner({ block, locale, tables }: { block: HTMLElement; locale: Locale; tables: SqlTables }) {
  const text = sqlStrings(locale);
  const t = courseStrings(locale).sql;
  const { query = "", setup = "", title = "SQL" } = block.dataset;
  const [source, setSource] = useState(query);
  // Chiều cao khối code lúc bắt đầu sửa: ô soạn thế chỗ nó mà không đẩy trang.
  const [editorHeight, setEditorHeight] = useState<number | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [isLoadingDb, setLoadingDb] = useState(false);
  const [output, setOutput] = useState<Output | null>(null);
  const editor = useRef<JavaEditorHandle>(null);
  const isEditing = editorHeight !== null;

  const startEditing = () => {
    if (block.hasAttribute("data-editing")) return;
    setEditorHeight(block.querySelector("pre")?.offsetHeight ?? 0);
    block.toggleAttribute("data-editing", true);
    prepareDatabase().catch(() => undefined);
  };

  useEffect(() => {
    const pre = block.querySelector("pre");
    // Bôi đen để chép thì không phải là muốn sửa.
    const onClick = () => {
      if (window.getSelection()?.isCollapsed !== false) startEditing();
    };
    pre?.addEventListener("click", onClick);
    return () => pre?.removeEventListener("click", onClick);
    // startEditing chỉ đụng tới block và các hàm set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block]);

  const run = async () => {
    if (isBusy) return;
    setBusy(true);
    const slow = window.setTimeout(() => setLoadingDb(true), 400);
    const reply = await runQuery(source, setup);
    window.clearTimeout(slow);
    setLoadingDb(false);
    setBusy(false);
    setOutput(reply.kind === "result" ? { kind: "done", outcome: reply.outcome, ms: reply.ms, sql: source } : { kind: reply.kind });
  };

  const diagnostics = useMemo<Diagnostic[]>(() => {
    if (output?.kind !== "done" || output.outcome.ok) return [];
    const { position, message } = output.outcome.error;
    return position ? [{ line: lineColumn(output.sql, position).line, severity: "error", message }] : [];
  }, [output]);

  const tools = block.querySelector("[data-sql-tools]");
  const editorSlot = block.querySelector("[data-sql-editor]");
  if (!tools || !editorSlot) return null;
  return (
    <>
      {isEditing &&
        createPortal(
          <div style={{ minHeight: editorHeight }}>
            <SqlEditor ref={editor} fit initialValue={query} onChange={setSource} onRun={() => void run()} diagnostics={diagnostics} label={text.editorLabel(title)} tables={tables} />
          </div>,
          editorSlot,
        )}
      {createPortal(
        <div lang={locale}>
          <div className="flex flex-wrap items-center gap-2 px-3 py-2">
            <Button type="button" size="sm" onClick={() => void run()} disabled={isBusy} aria-busy={isBusy} aria-label={`${text.run}: ${title}`} aria-keyshortcuts="Control+Enter Meta+Enter">
              {isBusy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {text.run}
            </Button>
            {isEditing ? (
              <Button type="button" variant="ghost" size="sm" disabled={source === query} onClick={() => editor.current?.setValue(query)}>
                <RotateCcw aria-hidden="true" />
                {t.reset}
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={startEditing}>
                <Pencil aria-hidden="true" />
                {t.edit}
              </Button>
            )}
            <p className="ml-auto text-meta text-muted-foreground tabular-nums max-sm:hidden">{t.engine}</p>
          </div>
          <div role="status">
            {(output || isBusy) && (
              // Cao tối thiểu từ lúc bấm, kết quả cũ giữ lại khi chạy lại: chữ bên dưới không nhảy lên nhảy xuống.
              <div className="min-h-32 border-t border-border p-3">
                {output ? <div className={cn("transition-opacity", isBusy && "opacity-50")}><OutputView output={output} locale={locale} /></div> : <Waiting label={isLoadingDb ? text.loadingDb : text.running} />}
              </div>
            )}
          </div>
        </div>,
        tools,
      )}
    </>
  );
}

function Waiting({ label }: { label: string }) {
  return (
    <>
      <div className="coderun-progress h-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span />
      </div>
      <p className="mt-2 text-ui text-muted-foreground">{label}</p>
    </>
  );
}

// Chạy xong mà không có bảng: mỗi câu đổi bao nhiêu dòng, rồi cách xem dữ liệu sau khi đổi.
function Changes({ changes, locale }: { changes: SqlChange[]; locale: Locale }) {
  const t = courseStrings(locale).sql;
  return (
    <div className="grid gap-1 text-ui">
      {changes.length === 0 && <p className="font-semibold text-foreground">{t.ran}</p>}
      {changes.map((change, index) => (
        <p key={index} className="font-semibold text-foreground tabular-nums">
          {t.changed(change.command, change.rows)}
        </p>
      ))}
      <p className="text-muted-foreground">{t.noTable}</p>
    </div>
  );
}

function OutputView({ output, locale }: { output: Output; locale: Locale }) {
  const text = sqlStrings(locale);
  if (output.kind !== "done") return <p className="text-ui text-destructive">{output.kind === "timeout" ? text.timeout(TIMEOUT_MS / 1000) : text.dbFailed}</p>;
  const { outcome } = output;
  if (!outcome.ok) {
    // Câu chạy xong mà không trả bảng (UPDATE, CREATE TABLE) không phải là lỗi.
    if (outcome.error.message === "no_result") return <Changes changes={outcome.changes ?? []} locale={locale} />;
    if (outcome.error.message === "empty") return <p className="text-ui text-foreground">{text.emptySql}</p>;
    return <SqlErrorView isRaw locale={locale} error={outcome.error} sql={output.sql} />;
  }
  return (
    <div className="grid gap-2">
      <p className="text-meta text-muted-foreground tabular-nums">{text.resultMeta(outcome.rowCount, output.ms)}</p>
      <DataGrid grid={{ ...outcome.result, rows: outcome.result.rows.slice(0, MAX_SHOWN_ROWS) }} nullLabel={text.nullValue} emptyLabel={text.noRows} maxHeight="max-h-80" />
      {outcome.rowCount > MAX_SHOWN_ROWS && <p className="text-meta text-muted-foreground">{text.truncated(MAX_SHOWN_ROWS)}</p>}
    </div>
  );
}
