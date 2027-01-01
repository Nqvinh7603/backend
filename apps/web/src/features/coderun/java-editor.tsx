"use client";

import { closeBrackets, closeBracketsKeymap, type CompletionSource } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { java } from "@codemirror/lang-java";
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { lintGutter, setDiagnostics, type Diagnostic as CmDiagnostic } from "@codemirror/lint";
import { EditorState, RangeSet, StateEffect, StateField, type Extension, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, drawSelection, EditorView, GutterMarker, gutterLineClass, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder } from "@codemirror/view";
import { classHighlighter } from "@lezer/highlight";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Locale } from "@/lib/i18n";
import type { Diagnostic } from "./api";
import { javaCompletions } from "./completion/java";
import { suggest } from "./completion/suggest";

// Trình soạn Java (CodeMirror 6, ~150 KB, chỉ tải trên trang bài tập). Màu cú pháp là class tok-* (classHighlighter),
// tô trong coderun.css theo token sáng/tối của site, nên đổi theme không cần dựng lại editor.
// Luyện SQL dùng lại đúng editor này với `language` (lang-sql) và chú thích riêng; mặc định vẫn là Java.
// markLines ("Chạy từng dòng"): tô dòng sắp chạy (và phần sắp chạy của dòng đó, nếu biết cột) cùng dòng của bước trước,
// rồi kéo dòng sắp chạy vào khung mà không lấy focus và không cuộn trang (phím mũi tên vẫn thuộc về thanh điều khiển,
// điện thoại không bật bàn phím). columns: [cột đầu, cột sau cuối], đếm từ 1. null = bỏ tô.
export type JavaEditorHandle = { setValue: (value: string) => void; focusLine: (line: number) => void; markLines: (current: number | null, done: number | null, columns?: [number, number] | null) => void };

type Marks = { current: number | null; done: number | null; columns: [number, number] | null };
const setMarks = StateEffect.define<Marks>();
const currentLine = Decoration.line({ class: "cm-trace-current" });
const doneLine = Decoration.line({ class: "cm-trace-done" });
const currentPart = Decoration.mark({ class: "cm-trace-part" });
class CurrentGutter extends GutterMarker {
  elementClass = "cm-trace-gutter";
}
const currentGutter = new CurrentGutter();
const marks = StateField.define<{ lines: DecorationSet; gutter: RangeSet<GutterMarker> }>({
  create: () => ({ lines: Decoration.none, gutter: RangeSet.empty }),
  update(value, transaction) {
    let next = transaction.docChanged ? { lines: value.lines.map(transaction.changes), gutter: value.gutter.map(transaction.changes) } : value;
    for (const effect of transaction.effects) {
      if (!effect.is(setMarks)) continue;
      const doc = transaction.state.doc;
      const { current, done, columns } = effect.value;
      const inDoc = (line: number | null): line is number => line !== null && line >= 1 && line <= doc.lines;
      const ranges: Range<Decoration>[] = [];
      let gutter: RangeSet<GutterMarker> = RangeSet.empty;
      if (inDoc(done) && done !== current) ranges.push(doneLine.range(doc.line(done).from));
      if (inDoc(current)) {
        const line = doc.line(current);
        ranges.push(currentLine.range(line.from));
        gutter = RangeSet.of([currentGutter.range(line.from)]);
        const from = columns ? Math.min(line.to, line.from + columns[0] - 1) : 0;
        const to = columns ? Math.min(line.to, line.from + columns[1] - 1) : 0;
        if (to > from) ranges.push(currentPart.range(from, to));
      }
      next = { lines: Decoration.set(ranges, true), gutter };
    }
    return next;
  },
  provide: (field) => [EditorView.decorations.from(field, (value) => value.lines), gutterLineClass.from(field, (value) => value.gutter)],
});

// fill: editor cao bằng khung chứa (màn làm bài); fit: cao theo số dòng code, tối đa 24rem (khối SQL trong bài học);
// không có cả hai thì cao 18–32rem như khối editor trong trang lab.
// completions: nguồn gợi ý khi gõ; null = tắt (bài kiểm tra trình độ).
// readOnly: chỉ xem (file khoá của bài Sự cố production): không sửa được nhưng vẫn chọn, chép, tìm được.
type Props = { initialValue: string; onChange: (value: string) => void; onRun: () => void; diagnostics: Diagnostic[]; label: string; language?: Extension; placeholderText?: string; indent?: number; fill?: boolean; fit?: boolean; readOnly?: boolean; onReady?: () => void; completions?: ((locale: Locale) => CompletionSource) | null };

const theme = EditorView.theme({
  "&": { fontSize: "14px", backgroundColor: "var(--card)", color: "var(--foreground)" },
  ".cm-content": { fontFamily: "var(--font-code), ui-monospace, monospace", padding: "10px 0", caretColor: "var(--foreground)" },
  ".cm-scroller": { fontFamily: "var(--font-code), ui-monospace, monospace", lineHeight: "1.6" },
  ".cm-gutters": { backgroundColor: "var(--card)", color: "var(--muted-foreground)", borderRight: "1px solid var(--border)" },
  ".cm-trace-current": { backgroundColor: "var(--primary-light)", boxShadow: "inset 3px 0 0 var(--primary)" },
  ".cm-trace-part": { borderRadius: "3px", backgroundColor: "color-mix(in srgb, var(--primary) 26%, transparent)" },
  ".cm-trace-done": { backgroundColor: "color-mix(in srgb, var(--foreground) 5%, transparent)" },
  ".cm-trace-gutter": { fontWeight: "600", color: "var(--primary)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--primary) 6%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "color-mix(in srgb, var(--primary) 10%, transparent)", color: "var(--foreground)" },
  "&.cm-focused": { outline: "none" },
  "&.cm-focused .cm-cursor": { borderLeftColor: "var(--foreground)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in srgb, var(--primary) 22%, transparent) !important" },
  ".cm-tooltip": { overflow: "hidden", border: "1px solid var(--border)", borderRadius: "var(--radius-lg)", backgroundColor: "var(--popover)", color: "var(--popover-foreground)" },
  ".cm-diagnostic-error": { borderLeft: "3px solid var(--destructive)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--destructive)", textUnderlineOffset: "3px" },
});

export const JavaEditor = forwardRef<JavaEditorHandle, Props>(function JavaEditor({ initialValue, onChange, onRun, diagnostics, label, language, placeholderText, indent = 4, fill, fit, readOnly = false, onReady, completions }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef({ onChange, onRun });
  callbacks.current = { onChange, onRun };

  useEffect(() => {
    if (!host.current) return;
    // Editor chỉ chạy ở trình duyệt nên đọc ngôn ngữ từ <html lang>, khỏi truyền qua mọi nơi dùng nó.
    const locale: Locale = document.documentElement.lang.startsWith("en") ? "en" : "vi";
    // Java gợi ý sẵn; ngôn ngữ khác tự đưa nguồn gợi ý (SQL), không có thì thôi (lệnh AWS).
    const source = completions === undefined ? (language ? null : javaCompletions) : completions;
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
          ...(source && !readOnly ? [suggest(source(locale), locale)] : []),
          indentUnit.of(" ".repeat(indent)),
          EditorState.tabSize.of(indent),
          language ?? java(),
          syntaxHighlighting(classHighlighter),
          lintGutter(),
          marks,
          placeholder(placeholderText ?? "void main() { … }"),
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
    onReady?.();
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
    markLines(lineNumber: number | null, done: number | null, columns: [number, number] | null = null) {
      const current = view.current;
      if (!current) return;
      current.dispatch({ effects: setMarks.of({ current: lineNumber, done, columns }) });
      if (lineNumber === null || lineNumber < 1 || lineNumber > current.state.doc.lines) return;
      // Chỉ cuộn bên trong editor: hiệu ứng scrollIntoView của CodeMirror cuộn cả trang, làm trang nhảy mỗi lần bấm bước.
      const block = current.lineBlockAt(current.state.doc.line(lineNumber).from);
      const scroller = current.scrollDOM;
      const top = current.documentPadding.top + block.top;
      if (top < scroller.scrollTop + 8) scroller.scrollTop = Math.max(0, top - 48);
      else if (top + block.height > scroller.scrollTop + scroller.clientHeight - 8) scroller.scrollTop = top + block.height - scroller.clientHeight + 48;
    },
  }));

  return <div ref={host} className={fill ? "coderun-editor h-full [&_.cm-editor]:h-full" : fit ? "coderun-editor [&_.cm-editor]:max-h-96" : "coderun-editor min-h-[18rem] [&_.cm-editor]:max-h-[32rem] [&_.cm-editor]:min-h-[18rem]"} />;
});
