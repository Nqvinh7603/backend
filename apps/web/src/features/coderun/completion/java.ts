import { type CompletionContext, type CompletionResult, type CompletionSource, snippetCompletion } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { Locale } from "@/lib/i18n";
import { type JavaClass, LIBRARY, mask, membersOf, scopeOf, show, type Scope, typeBefore } from "./java-types";
import { applying, info, insertion, type Suggestion } from "./suggest";

// Gợi ý Java: sau dấu chấm là phương thức của đúng kiểu đó, còn lại là biến và hàm trong bài, từ khoá, mẫu câu và lớp trong JDK.
// Chọn một lớp chưa import thì dòng import được thêm luôn ở đầu file.

const KEYWORDS = "abstract boolean break byte case catch char class continue default do double else enum extends false final finally float for if implements import instanceof int interface long new null package private protected public record return short static super switch synchronized this throw throws true try var void volatile while yield".split(" ");

const SNIPPETS: { label: string; body: string; vi: string; en: string }[] = [
  { label: "sout", body: "System.out.println(${});", vi: "In ra một dòng", en: "Print one line" },
  { label: "psvm", body: "public static void main(String[] args) {\n\t${}\n}", vi: "Hàm main", en: "The main method" },
  { label: "fori", body: "for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}", vi: "Vòng lặp theo chỉ số", en: "Loop with an index" },
  { label: "foreach", body: "for (var ${item} : ${items}) {\n\t${}\n}", vi: "Duyệt từng phần tử", en: "Loop over each element" },
  { label: "ifelse", body: "if (${condition}) {\n\t${}\n} else {\n\t\n}", vi: "Rẽ hai nhánh", en: "Two branches" },
  { label: "trycatch", body: "try {\n\t${}\n} catch (${Exception} e) {\n\t\n}", vi: "Bắt lỗi", en: "Catch an error" },
  { label: "switch", body: "switch (${value}) {\n\tcase ${} -> ${};\n\tdefault -> ${};\n}", vi: "Chọn theo giá trị", en: "Choose by value" },
];

/** Dòng import cần thêm cho một lớp, hoặc null khi đã có (đúng lớp, cả gói, hay cả module java.base). */
export function importFor(code: string, item: JavaClass): { from: number; insert: string } | null {
  const outer = item.name.split(".")[0];
  if (!item.pack || item.pack === "java.lang") return null;
  const clean = mask(code);
  const pack = item.pack.replaceAll(".", "\\.");
  if (new RegExp(`^\\s*import\\s+(?:${pack}\\.(?:${outer}|\\*)|module\\s+java\\.base)\\s*;`, "m").test(clean)) return null;
  const line = `import ${item.pack}.${outer};\n`;
  const last = [...clean.matchAll(/^[ \t]*import\s[^;\n]*;[^\n]*(\n|$)/gm)].pop();
  if (last) return last[1] ? { from: last.index + last[0].length, insert: line } : { from: code.length, insert: `\n${line.trimEnd()}` };
  const pkg = /^[ \t]*package\s[^;\n]*;[^\n]*\n/m.exec(clean);
  const from = pkg ? pkg.index + pkg[0].length : 0;
  const before = pkg ? "\n" : "";
  return { from, insert: `${before}${line}${/^\s*\n/.test(code.slice(from)) ? "" : "\n"}` };
}

const TYPES = { c: "class", a: "class", i: "interface", e: "enum" } as const;

function classItem(item: JavaClass, locale: Locale, isNew: boolean): Suggestion {
  const outer = item.name.split(".")[0];
  const generic = item.params.length > 0;
  return {
    label: item.name,
    type: TYPES[item.kind],
    detail: generic ? `<${item.params.join(", ")}>` : undefined,
    meta: item.pack === "java.lang" ? undefined : item.pack,
    boost: item.isLocal ? 40 : generic ? 6 : 0,
    // Khung mô tả nói trước dòng import sẽ được thêm: người mới thấy vì sao đầu file đổi.
    info: info([item[locale], item.pack && item.pack !== "java.lang" ? `import ${item.pack}.${outer};` : undefined]),
    apply: applying((state, from, to) => {
      const next = state.sliceDoc(to, to + 1);
      const tail = isNew && next !== "(" && next !== "<" ? `${generic ? "<>" : ""}()` : "";
      return insertion(from, to, item.name + tail, tail && !generic ? 1 : 0, importFor(state.sliceDoc(), item));
    }),
  };
}

function memberItems(scope: Scope, end: number, locale: Locale): Suggestion[] | null {
  const receiver = typeBefore(scope, end);
  if (!receiver) return null;
  const items: Suggestion[] = membersOf(scope, receiver.type, receiver.isStatic).map(({ member, owner, returns }, index) => ({
    label: member.name,
    // Trùng tên khác tham số: CodeMirror gộp các dòng giống hệt nhau, tham số giữ chúng tách ra.
    detail: member.isField ? undefined : `(${member.params})`,
    type: member.isField ? "variable" : "method",
    meta: member.returns === "Object" ? undefined : show(returns) || member.returns,
    boost: owner.name === "Object" ? -60 : Math.max(-40, 30 - index),
    isPlain: member.isField,
    info: info([member[locale]]),
    apply: member.isField
      ? undefined
      : applying((state, from, to) => {
          const hasParens = state.sliceDoc(to, to + 1) === "(";
          return insertion(from, to, hasParens ? member.name : `${member.name}()`, hasParens || !member.params ? 0 : 1);
        }),
  }));
  if (receiver.isStatic) for (const [name, item] of scope.classes) if (name.startsWith(`${receiver.type.name}.`)) items.push({ ...classItem(item, locale, false), label: name.split(".")[1], apply: name.split(".")[1], isPlain: true });
  return items;
}

function localNames(scope: Scope, position: number): Suggestion[] {
  const found = new Map<string, Suggestion>();
  const type = /(?<![\w.])((?:int|long|double|float|boolean|char|byte|short|var|void|[A-Z]\w*(?:\.[A-Z]\w*)?)(?:<[^;(){}=]*>)?(?:\s*\[\s*\])*(?:\.\.\.)?)\s+([a-z_]\w*)\s*([=;:,()])/g;
  for (const match of scope.code.matchAll(type)) {
    const [, declared, name, next] = match;
    if (KEYWORDS.includes(name) || found.has(name) || name === "main") continue;
    if (next === "(") {
      const params = /^[^)]*/.exec(scope.code.slice(match.index + match[0].length))?.[0].trim() ?? "";
      const names = params ? params.split(",").map((part) => part.trim().split(/\s+/).pop()).join(", ") : "";
      found.set(name, { label: name, detail: `(${names})`, type: "method", meta: declared, boost: 45, apply: applying((state, from, to) => insertion(from, to, state.sliceDoc(to, to + 1) === "(" ? name : `${name}()`, state.sliceDoc(to, to + 1) === "(" || !names ? 0 : 1)) });
    } else if (match.index < position && match.index + match[0].length - 1 !== position) {
      const resolved = declared === "var" ? typeBefore(scope, match.index + match[0].length - 1) : null;
      found.set(name, { label: name, type: "variable", meta: resolved ? show(resolved.type) : declared === "var" ? undefined : declared.replace(/\s+/g, " "), boost: 60, isPlain: true });
    }
  }
  for (const match of scope.code.slice(0, position).matchAll(/(?:\(([\w\s,]+)\)|(?<![\w.])([a-z]\w*))\s*->/g)) {
    for (const part of (match[1] ?? match[2]).split(",")) {
      const name = part.trim().split(/\s+/).pop()!;
      if (/^[a-z_]\w*$/.test(name) && !found.has(name)) found.set(name, { label: name, type: "variable", boost: 55, isPlain: true });
    }
  }
  return [...found.values()];
}

// Gõ tiếp trong cùng một từ thì lọc danh sách đang mở, không hỏi lại nguồn: Tab ngay sau phím chữ vẫn chèn đúng gợi ý.
const WORD = /^\w*$/;

// Đang đặt tên cho biến (int so, List<String> ten): không chen gợi ý vào.
const NAMING = /(?:\b(?:int|long|double|float|boolean|char|byte|short|var|void)(?:\s*\[\s*\])*|\b[A-Z]\w*(?:\[\s*\])*|[\w?>\]]>)\s+\w*$/;

export const javaCompletions =
  (locale: Locale): CompletionSource =>
  (context: CompletionContext): CompletionResult | null => {
    const inside = syntaxTree(context.state).resolveInner(context.pos, -1).name;
    if (/Comment|StringLiteral|CharacterLiteral|TextBlock/.test(inside)) return null;
    const source = context.state.sliceDoc();
    const line = context.state.doc.lineAt(context.pos);
    const before = source.slice(line.from, context.pos);
    const word = /[A-Za-z_]\w*$/.exec(before)?.[0] ?? "";
    const from = context.pos - word.length;

    const importing = /^\s*import\s+((?:static\s+)?)([\w.]*)$/.exec(before);
    if (importing && !importing[1]) {
      const options: Suggestion[] = [...LIBRARY.values()].filter((item) => item.pack !== "java.lang" && !item.name.includes(".")).map((item) => ({ label: `${item.pack}.${item.name}`, type: TYPES[item.kind], info: info([item[locale]]), apply: applying((state, start, to) => insertion(start, to, `${item.pack}.${item.name}${state.sliceDoc(to, to + 1) === ";" ? "" : ";"}`)) }));
      return { from: context.pos - importing[2].length, options, validFor: /^[\w.]*$/ };
    }
    if (/^\s*(?:import|package)\s/.test(before)) return null;

    const lead = source.slice(0, from).trimEnd();
    if (lead.endsWith(".") && !/\d\.$/.test(lead)) {
      const options = memberItems(scopeOf(source), lead.length - 1, locale);
      return options?.length ? { from, options, validFor: WORD } : null;
    }
    if (/::$/.test(lead)) {
      const scope = scopeOf(source);
      const receiver = typeBefore(scope, lead.length - 2);
      if (!receiver) return null;
      const members = [...membersOf(scope, receiver.type, false), ...(receiver.isStatic ? membersOf(scope, receiver.type, true) : [])].filter((item) => !item.member.isField);
      const labels = new Map(members.map((item): [string, Suggestion] => [item.member.name, { label: item.member.name, type: "method", meta: show(item.returns) || undefined, isPlain: true, boost: item.owner.name === "Object" ? -60 : 0 }]));
      if (receiver.isStatic) labels.set("new", { label: "new", type: "keyword", isPlain: true });
      return { from, options: [...labels.values()], validFor: WORD };
    }
    if (!word && !context.explicit) return null;
    if (/\d$/.test(source.slice(0, from))) return null;
    if (!context.explicit && NAMING.test(before) && !/\b(?:class|record|interface|enum|instanceof)\s+[\w<>, ]*\s\w*$/.test(before)) return null;
    if (/\b(?:class|record|interface|enum)\s+\w*$/.test(before)) return null;

    const scope = scopeOf(source);
    const isNew = /\bnew\s+$/.test(source.slice(0, from));
    const classes = [...scope.classes.values()].filter((item) => !item.name.includes(".") && (!isNew || item.kind === "c") && !(item.name === "Object" && !isNew)).map((item) => classItem(item, locale, isNew));
    if (isNew) return { from, options: classes, validFor: WORD };
    if (/@$/.test(source.slice(0, from))) return { from, options: ["Override", "FunctionalInterface", "SuppressWarnings", "Deprecated"].map((label): Suggestion => ({ label, type: "interface", isPlain: true })), validFor: WORD };
    return {
      from,
      validFor: WORD,
      options: [
        ...localNames(scope, from),
        ...KEYWORDS.map((label): Suggestion => ({ label, type: "keyword", boost: 20, isPlain: true })),
        ...SNIPPETS.map((item): Suggestion => ({ ...snippetCompletion(item.body, { label: item.label, detail: item[locale] }), type: "snippet", boost: 10 })),
        ...classes,
      ],
    };
  };
