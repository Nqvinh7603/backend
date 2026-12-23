"use client";

import { autocompletion, closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { java } from "@codemirror/lang-java";
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { lintGutter, setDiagnostics, type Diagnostic as CmDiagnostic } from "@codemirror/lint";
import { EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Diagnostic } from "./api";

// Trình soạn Java (CodeMirror 6, ~150 KB, chỉ tải trên trang bài tập). Màu cú pháp là class tok-* (classHighlighter),
// tô trong coderun.css theo token sáng/tối của site, nên đổi theme không cần dựng lại editor.
// Luyện SQL dùng lại đúng editor này với `language` (lang-sql) và chú thích riêng; mặc định vẫn là Java.
export type JavaEditorHandle = { setValue: (value: string) => void; focusLine: (line: number) => void };

// fill: editor cao bằng khung chứa (màn làm bài); không có thì cao 18–32rem như khối editor trong trang lab.
// readOnly: chỉ xem (file khoá của bài Sự cố production): không sửa được nhưng vẫn chọn, chép, tìm được.
type Props = { initialValue: string; onChange: (value: string) => void; onRun: () => void; diagnostics: Diagnostic[]; label: string; language?: Extension; placeholderText?: string; indent?: number; fill?: boolean; readOnly?: boolean };

const theme = EditorView.theme({
  "&": { fontSize: "14px", backgroundColor: "var(--card)", color: "var(--foreground)" },
  ".cm-content": { fontFamily: "var(--font-code), ui-monospace, monospace", padding: "10px 0", caretColor: "var(--foreground)" },
  ".cm-scroller": { fontFamily: "var(--font-code), ui-monospace, monospace", lineHeight: "1.6" },
  ".cm-gutters": { backgroundColor: "var(--card)", color: "var(--muted-foreground)", borderRight: "1px solid var(--border)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--primary) 6%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "color-mix(in srgb, var(--primary) 10%, transparent)", color: "var(--foreground)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-cursor": { borderLeftColor: "var(--foreground)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in srgb, var(--primary) 22%, transparent) !important" },
  ".cm-tooltip": { overflow: "hidden", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", backgroundColor: "var(--popover)", color: "var(--popover-foreground)" },
  ".cm-diagnostic-error": { borderLeft: "3px solid var(--destructive)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--destructive)", textUnderlineOffset: "3px" },
});

export const JavaEditor = forwardRef<JavaEditorHandle, Props>(function JavaEditor({ initialValue, onChange, onRun, diagnostics, label, language, placeholderText, indent = 4, fill, readOnly = false }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef({ onChange, onRun });
  callbacks.current = { onChange, onRun };

  useEffect(() => {
    if (!host.current) return;
    const created = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          autocompletion({ activateOnTyping: false }),
          indentUnit.of(" ".repeat(indent)),
          EditorState.tabSize.of(indent),
          language ?? java(),
          syntaxHighlighting(classHighlighter),
          lintGutter(),
          placeholder(placeholderText ?? "public class Main { … }"),
          keymap.of([{ key: "Mod-Enter", run: () => (callbacks.current.onRun(), true) }, indentWithTab, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
          }),
          EditorView.contentAttributes.of({ "aria-label": label }),
          ...(readOnly ? [EditorState.readOnly.of(true), EditorView.contentAttributes.of({ "aria-readonly": "true" })] : []),
          theme,
        ],
      }),
    });
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
    };
    // Editor dựng một lần; đổi code từ ngoài đi qua setValue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const current = view.current;
    if (!current) return;
    const doc = current.state.doc;
    const marks: CmDiagnostic[] = diagnostics
      .filter((item) => item.line >= 1 && item.line <= doc.lines)
      .map((item) => {
        const line = doc.line(item.line);
        return { from: line.from, to: Math.max(line.from, line.to), severity: item.severity === "warning" ? "warning" : "error", message: item.message };
      });
    current.dispatch(setDiagnostics(current.state, marks));
  }, [diagnostics]);

  useImperativeHandle(ref, () => ({
    setValue(value: string) {
      const current = view.current;
      if (current) current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
    },
    focusLine(lineNumber: number) {
      const current = view.current;
      if (!current) return;
      const line = current.state.doc.line(Math.min(Math.max(1, lineNumber), current.state.doc.lines));
      current.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: "center" }) });
      current.focus();
    },
  }));

  return <div ref={host} className={fill ? "coderun-editor h-full [&_.cm-editor]:h-full" : "coderun-editor min-h-[18rem] [&_.cm-editor]:max-h-[32rem] [&_.cm-editor]:min-h-[18rem]"} />;
});
