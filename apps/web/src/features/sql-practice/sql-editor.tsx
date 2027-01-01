"use client";

import { PostgreSQL, sql } from "@codemirror/lang-sql";
import { forwardRef } from "react";
import { sqlCompletions, type SqlTables } from "@/features/coderun/completion/sql";
import type { Diagnostic } from "@/features/coderun/api";
import { JavaEditor, type JavaEditorHandle } from "@/features/coderun/java-editor";

// Editor của bài SQL: đúng editor CodeMirror của bài Java, đổi sang cú pháp PostgreSQL. Cả file tải lười cùng CodeMirror.
const SQL_LANGUAGE = sql({ dialect: PostgreSQL, upperCaseKeywords: true });

type Props = { initialValue: string; onChange: (value: string) => void; onRun: () => void; diagnostics: Diagnostic[]; label: string; fill?: boolean; fit?: boolean; tables: SqlTables };

export const SqlEditor = forwardRef<JavaEditorHandle, Props>(function SqlEditor({ tables, ...props }, ref) {
  return <JavaEditor ref={ref} {...props} completions={(locale) => sqlCompletions(tables, locale)} language={SQL_LANGUAGE} placeholderText="SELECT …" indent={2} />;
});
