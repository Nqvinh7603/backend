import { acceptCompletion, autocompletion, closeCompletion, moveCompletionSelection, pickedCompletion, selectedCompletion, startCompletion, type Completion, type CompletionSource } from "@codemirror/autocomplete";
import type { EditorState, Extension, TransactionSpec } from "@codemirror/state";
import { Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import type { Locale } from "@/lib/i18n";
import "./suggest.css";

// Khung gợi ý dùng chung cho Java và SQL: mỗi dòng có ô chữ cái theo loại, tên, tham số, rồi kiểu hoặc gói ở mép phải.
// Tab và Enter chèn, Esc đóng, Ctrl+Space mở. Kiểu dáng: suggest.css.
export type Kind = "class" | "interface" | "enum" | "method" | "variable" | "keyword" | "snippet" | "table" | "column" | "function";
export type Suggestion = Completion & {
  type: Kind;
  /** Chữ ở mép phải: kiểu trả về, gói, kiểu cột. */
  meta?: string;
  /** Chèn gì khác nhãn thì có ở đây; không có thì gõ đúng nhãn rồi bấm Enter là xuống dòng như thường. */
  isPlain?: boolean;
};

const LETTERS: Record<Kind, string> = { class: "C", interface: "I", enum: "E", method: "m", variable: "x", keyword: "k", snippet: "S", table: "T", column: "c", function: "f" };
const HINT: Record<Locale, string> = { vi: "Tab để chèn, Esc để đóng", en: "Tab to insert, Esc to close" };

// Chữ vừa gõ đã đúng bằng gợi ý đang chọn: Enter phải xuống dòng, không "chèn" lại chính chữ đó.
const isTyped = (state: EditorState, item: Completion | null) => {
  if (!item || !(item as Suggestion).isPlain) return false;
  const head = state.selection.main.head;
  return state.sliceDoc(Math.max(0, head - item.label.length), head).toLowerCase() === item.label.toLowerCase();
};

const element = (tag: string, className: string, text: string) => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

export function suggest(source: CompletionSource, locale: Locale): Extension {
  return [
    Prec.highest(
      keymap.of([
        { key: "Tab", run: acceptCompletion },
        { key: "Enter", run: (view) => (isTyped(view.state, selectedCompletion(view.state)) ? (closeCompletion(view), false) : acceptCompletion(view)) },
        { key: "ArrowDown", run: moveCompletionSelection(true) },
        { key: "ArrowUp", run: moveCompletionSelection(false) },
        { key: "PageDown", run: moveCompletionSelection(true, "page") },
        { key: "PageUp", run: moveCompletionSelection(false, "page") },
        { key: "Escape", run: closeCompletion },
        { key: "Ctrl-Space", run: startCompletion },
        { mac: "Alt-Escape", run: startCompletion },
      ]),
    ),
    autocompletion({
      override: [source],
      defaultKeymap: false,
      activateOnTypingDelay: 40,
      icons: false,
      maxRenderedOptions: 60,
      tooltipClass: () => "sg",
      optionClass: (item) => `sg-${item.type}${item.detail && !item.detail.startsWith("(") && !item.detail.startsWith("<") ? " sg-gap" : ""}`,
      addToOptions: [
        { position: 10, render: (item) => Object.assign(element("span", "sg-kind", LETTERS[(item as Suggestion).type] ?? ""), { ariaHidden: "true" }) },
        { position: 90, render: (item) => ((item as Suggestion).meta ? element("span", "sg-meta", (item as Suggestion).meta!) : null) },
      ],
    }),
    // Dòng nhắc phím ở chân khung (CSS đọc biến này), không thêm phần tử vào danh sách của CodeMirror.
    EditorView.editorAttributes.of({ style: `--sg-hint: ${JSON.stringify(HINT[locale])}` }),
  ];
}

export const info = (lines: (string | undefined)[]) => {
  const shown = lines.filter((line): line is string => Boolean(line));
  if (shown.length === 0) return undefined;
  return () => {
    const box = element("div", "sg-info", "");
    for (const line of shown) box.append(element("p", "", line));
    return box;
  };
};

// Chèn chữ, đặt con trỏ lùi `back` ký tự (vào giữa cặp ngoặc), kèm một chỗ chèn khác (dòng import) trong cùng một bước undo.
export function insertion(from: number, to: number, insert: string, back = 0, extra: { from: number; insert: string } | null = null): TransactionSpec {
  const shift = extra && extra.from <= from ? extra.insert.length : 0;
  return { changes: extra ? [{ from, to, insert }, extra] : { from, to, insert }, selection: { anchor: from + shift + insert.length - back }, scrollIntoView: true, userEvent: "input.complete" };
}

export const applying = (build: (state: EditorState, from: number, to: number) => TransactionSpec) => (view: EditorView, item: Completion, from: number, to: number) => {
  view.dispatch(view.state.update(build(view.state, from, to), { annotations: pickedCompletion.of(item) }));
};
