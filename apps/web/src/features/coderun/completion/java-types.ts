import { JAVA_LIBRARY } from "./java-library";

// Đoán kiểu đủ dùng cho gợi ý: đọc thẳng code đang gõ (thường chưa biên dịch được), không phải một trình biên dịch.
export type Type = { name: string; args: Type[]; dims: number };
export type Member = { name: string; params: string; returns: string; isStatic: boolean; isField?: boolean; vi: string; en: string };
export type JavaClass = { pack: string; name: string; params: string[]; parent: string | null; kind: "c" | "a" | "i" | "e"; members: Member[]; vi: string; en: string; isLocal?: boolean };

const cells = (line: string) => line.split("|").map((cell) => cell.trim());

function parseLibrary(): Map<string, JavaClass> {
  const classes = new Map<string, JavaClass>();
  let current: JavaClass | null = null;
  for (const raw of JAVA_LIBRARY.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const [head, ...rest] = cells(line);
    if (head.startsWith("# ")) {
      const match = /^# (\S+) ([\w.]+)(?:<([^>]*)>)?(?: : (\w+))?$/.exec(head)!;
      current = { pack: match[1], name: match[2], params: match[3] ? match[3].split(",").map((p) => p.trim()) : [], parent: match[4] ?? null, kind: rest[0] as JavaClass["kind"], members: [], vi: rest[1] ?? "", en: rest[2] ?? "" };
      classes.set(current.name, current);
      continue;
    }
    const match = /^(static )?(\w+)\(([^)]*)\) (.+)$/.exec(head)!;
    current!.members.push({ name: match[2], params: match[3], returns: match[4], isStatic: Boolean(match[1]), vi: rest[0] ?? "", en: rest[1] ?? "" });
  }
  return classes;
}
export const LIBRARY = parseLibrary();

const PRIMITIVE = "int|long|double|float|boolean|char|byte|short";

// Chuỗi và chú thích thành ký tự giữ chỗ cùng độ dài, để dấu ngoặc hay chữ trong đó không làm lệch việc đọc code.
export function mask(code: string): string {
  return code.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, (part) => {
    const quote = part[0];
    if (quote === "/") return part.replace(/[^\n]/g, " ");
    if (part.length < 2) return quote;
    return quote + part.slice(1, -1).replace(/[^\n]/g, "_") + quote;
  });
}

export function parseType(text: string): Type | null {
  const source = text.trim();
  const head = /^(?:[a-z][\w]*\.)*([A-Za-z_]\w*(?:\.[A-Z]\w*)*)/.exec(source);
  if (!head) return null;
  let at = head[0].length;
  const args: Type[] = [];
  if (source[at] === "<") {
    let depth = 0;
    let start = at + 1;
    for (let i = at; i < source.length; i++) {
      const c = source[i];
      if (c === "<") depth++;
      if ((c === "," && depth === 1) || (c === ">" && depth === 1)) {
        const arg = parseType(source.slice(start, i).replace(/^\s*\?\s*(?:extends|super)\s+/, ""));
        if (arg) args.push(arg);
        start = i + 1;
      }
      if (c === ">" && --depth === 0) {
        at = i + 1;
        break;
      }
    }
  }
  return { name: head[1], args, dims: (source.slice(at).match(/\[\s*\]|\.\.\./g) ?? []).length };
}

const matching = (code: string, close: number, open: string, shut: string) => {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (code[i] === shut) depth++;
    else if (code[i] === open && --depth === 0) return i;
  }
  return -1;
};
const closing = (code: string, open: number, start = "{", shut = "}") => {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    if (code[i] === start) depth++;
    else if (code[i] === shut && --depth === 0) return i;
  }
  return code.length;
};

const TYPE = `(?:(?:${PRIMITIVE}|[A-Z]\\w*(?:\\.[A-Z]\\w*)*)(?:<[^;(){}=]*>)?(?:\\s*\\[\\s*\\])*(?:\\.\\.\\.)?)`;

// Lớp, record, enum, interface khai báo ngay trong bài: thuộc tính, phương thức, thành phần của record.
export function localClasses(code: string): Map<string, JavaClass> {
  const found = new Map<string, JavaClass>();
  for (const match of code.matchAll(/\b(class|record|interface|enum)\s+([A-Z]\w*)\s*(?:<([^>{(]*)>)?/g)) {
    const [, kind, name, params] = match;
    const from = match.index + match[0].length;
    const members: Member[] = [];
    const add = (member: Partial<Member> & { name: string; returns: string }) => members.push({ params: "", isStatic: false, vi: "", en: "", ...member });
    let brace = code.indexOf("{", from);
    if (kind === "record" && code[from] === "(") {
      const end = closing(code, from, "(", ")");
      for (const part of splitTop(code.slice(from + 1, end))) {
        const field = /^([\s\S]*\S)\s+(\w+)$/.exec(part.trim());
        if (field) add({ name: field[2], returns: field[1] });
      }
      brace = code.indexOf("{", end);
    }
    const header = code.slice(from, brace === -1 ? from : brace);
    if (brace !== -1) {
      const body = topLevel(code.slice(brace + 1, closing(code, brace)));
      if (kind === "enum") {
        for (const value of splitTop(body.split(";")[0])) {
          const constant = /^\s*([A-Z]\w*)/.exec(value);
          if (constant) add({ name: constant[1], returns: name, isStatic: true, isField: true });
        }
      }
      for (const method of body.matchAll(new RegExp(`((?:\\b(?:public|private|protected|static|final|abstract|default|synchronized)\\s+)*)(?:<[^>]*>\\s*)?(${TYPE}|void)\\s+(\\w+)\\s*\\(([^)]*)\\)`, "g"))) {
        add({ name: method[3], returns: method[2], params: names(method[4]), isStatic: /\bstatic\b/.test(method[1]) });
      }
      for (const field of body.matchAll(new RegExp(`((?:\\b(?:public|private|protected|static|final|volatile)\\s+)*)(${TYPE})\\s+(\\w+)\\s*(?=[=;])`, "g"))) {
        add({ name: field[3], returns: field[2], isStatic: /\bstatic\b/.test(field[1]), isField: true });
      }
    }
    if (kind === "enum") {
      add({ name: "values", returns: `${name}[]`, isStatic: true });
      add({ name: "valueOf", params: "text", returns: name, isStatic: true });
      add({ name: "name", returns: "String" });
      add({ name: "ordinal", returns: "int" });
    }
    const parent = /\bextends\s+([A-Z]\w*)/.exec(header) ?? /\bimplements\s+([A-Z]\w*)/.exec(header);
    found.set(name, { pack: "", name, params: params ? params.split(",").map((p) => p.trim().split(/\s/)[0]) : [], parent: parent?.[1] ?? null, kind: kind === "enum" ? "e" : kind === "interface" ? "i" : "c", members, vi: "", en: "", isLocal: true });
  }
  return found;
}

const names = (params: string) =>
  splitTop(params)
    .map((part) => part.trim().split(/\s+/).pop() ?? "")
    .filter(Boolean)
    .join(", ");

function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if ("<({[".includes(text[i])) depth++;
    else if (">)}]".includes(text[i])) depth--;
    else if (text[i] === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.filter((part) => part.trim());
}

// Chỉ giữ phần không nằm trong ngoặc nhọn con: thân phương thức thành khoảng trắng.
function topLevel(body: string): string {
  let depth = 0;
  let out = "";
  for (const c of body) {
    if (c === "}") depth--;
    out += depth > 0 ? " " : c;
    if (c === "{") depth++;
  }
  return out;
}

export type Scope = { code: string; classes: Map<string, JavaClass> };
export const scopeOf = (source: string): Scope => {
  const code = mask(source);
  return { code, classes: new Map([...LIBRARY, ...localClasses(code)]) };
};

const simple = (name: string, args: Type[] = []): Type => ({ name, args, dims: 0 });

const substitute = (type: Type, names: string[], args: Type[]): Type => {
  const index = type.dims === 0 && type.args.length === 0 ? names.indexOf(type.name) : -1;
  if (index !== -1) return args[index] ?? type;
  return { ...type, args: type.args.map((arg) => substitute(arg, names, args)) };
};

/** Mọi thành viên gọi được trên một kiểu, kể cả thừa kế, với tham số kiểu đã thay (List<Order>.get trả Order). */
export function membersOf(scope: Scope, type: Type, isStatic: boolean): { member: Member; owner: JavaClass; returns: Type | null }[] {
  if (type.dims > 0) return isStatic ? [] : [{ member: { name: "length", params: "", returns: "int", isStatic: false, isField: true, vi: "số ô của mảng", en: "number of cells" }, owner: LIBRARY.get("Object")!, returns: simple("int") }];
  const out: { member: Member; owner: JavaClass; returns: Type | null }[] = [];
  const seen = new Set<string>();
  const args = type.args;
  let owner = scope.classes.get(type.name) ?? null;
  const visited = new Set<string>();
  const root = scope.classes.get("Object")!;
  while (owner && !visited.has(owner.name)) {
    visited.add(owner.name);
    for (const member of owner.members) {
      const key = `${member.name}(${member.params}`;
      if (member.isStatic !== isStatic || seen.has(key)) continue;
      seen.add(key);
      const returns = parseType(member.returns);
      out.push({ member, owner, returns: returns && substitute(returns, owner.params, args) });
    }
    owner = owner.parent ? (scope.classes.get(owner.parent) ?? null) : isStatic || owner === root ? null : root;
  }
  return out;
}

const PLAIN_WORD = /[A-Za-z_]\w*$/;

/** Kiểu của biểu thức kết thúc ngay trước `end`. isStatic: biểu thức là tên lớp (Math, Order). */
export function typeBefore(scope: Scope, end: number, depth = 0): { type: Type; isStatic: boolean } | null {
  if (depth > 24) return null;
  const { code } = scope;
  let at = end;
  while (at > 0 && /\s/.test(code[at - 1])) at--;
  const last = code[at - 1];
  const value = (type: Type | null) => type && { type, isStatic: false };
  if (last === '"') return value(simple("String"));
  if (last === "'") return value(simple("char"));
  if (last === "]") {
    const open = matching(code, at - 1, "[", "]");
    const base = open > 0 ? typeBefore(scope, open, depth + 1) : null;
    return base && base.type.dims > 0 ? value({ ...base.type, dims: base.type.dims - 1 }) : null;
  }
  if (last === ")") {
    const open = matching(code, at - 1, "(", ")");
    if (open < 0) return null;
    const before = code.slice(0, open);
    const made = /\bnew\s+([A-Z][\w.]*\s*(?:<[^;(){}]*>)?)\s*$/.exec(before);
    if (made) return value(parseType(made[1]));
    const name = PLAIN_WORD.exec(before.trimEnd())?.[0];
    if (!name) {
      const cast = /^\(\s*\(([^()]+)\)/.exec(code.slice(open, at));
      return cast ? value(parseType(cast[1])) : typeBefore(scope, at - 1, depth + 1);
    }
    const start = before.trimEnd().length - name.length;
    const dot = before.slice(0, start).trimEnd();
    const count = splitTop(code.slice(open + 1, at - 1)).length;
    const pick = (list: { member: Member; returns: Type | null }[]) => {
      const same = list.filter((item) => item.member.name === name && !item.member.isField);
      return value((same.find((item) => splitTop(item.member.params).length === count) ?? same[0])?.returns ?? null);
    };
    if (dot.endsWith(".")) {
      const receiver = typeBefore(scope, dot.length - 1, depth + 1);
      return receiver && pick(membersOf(scope, receiver.type, receiver.isStatic));
    }
    const own = [...code.matchAll(new RegExp(`(${TYPE})\\s+${name}\\s*\\(`, "g"))][0];
    return own ? value(parseType(own[1])) : null;
  }
  const word = PLAIN_WORD.exec(code.slice(0, at))?.[0];
  if (!word) return null;
  const start = at - word.length;
  if (word === "this") {
    const around = [...code.slice(0, start).matchAll(/\b(?:class|record|enum)\s+([A-Z]\w*)/g)].pop();
    return around ? value(simple(around[1])) : null;
  }
  const before = code.slice(0, start).trimEnd();
  if (before.endsWith(".")) {
    const nested = scope.classes.has(`${PLAIN_WORD.exec(before.slice(0, -1))?.[0]}.${word}`) ? `${PLAIN_WORD.exec(before.slice(0, -1))![0]}.${word}` : null;
    if (nested) return { type: simple(nested), isStatic: true };
    const receiver = typeBefore(scope, before.length - 1, depth + 1);
    const field = receiver && membersOf(scope, receiver.type, receiver.isStatic).find((item) => item.member.isField && item.member.name === word);
    return field ? value(field.returns) : null;
  }
  const variable = variableType(scope, word, start, depth);
  if (variable) return value(variable);
  return scope.classes.has(word) ? { type: simple(word), isStatic: true } : null;
}

const elementOf = (scope: Scope, type: Type): Type | null => {
  if (type.dims > 0) return { ...type, dims: type.dims - 1 };
  return type.args[0] ?? null;
};

function variableType(scope: Scope, name: string, position: number, depth: number): Type | null {
  const { code } = scope;
  const declared = [...code.matchAll(new RegExp(`(?<![\\w.])(${TYPE}|var)\\s+${name}\\s*(?=[=;:,)])`, "g"))];
  const nearest = declared.filter((match) => match.index < position).pop() ?? declared[0];
  // x -> x.: kiểu lấy từ thứ đang gọi (orders.stream().filter(o -> o.)).
  const lambda = [...code.slice(0, position).matchAll(new RegExp(`(?:\\(\\s*([\\w\\s,]*\\b${name}\\b[\\w\\s,]*)\\)|(?<![\\w.])${name})\\s*->`, "g"))].pop();
  if (lambda && (!nearest || nearest.index < lambda.index)) {
    let open = lambda.index - 1;
    for (let level = 0; open >= 0; open--) {
      if (")]}".includes(code[open])) level++;
      else if ("([{".includes(code[open]) && level-- === 0) break;
    }
    const method = PLAIN_WORD.exec(code.slice(0, Math.max(0, open)).trimEnd())?.[0];
    const dot = method ? code.slice(0, open).trimEnd().slice(0, -method.length).trimEnd() : "";
    const receiver = dot.endsWith(".") ? typeBefore(scope, dot.length - 1, depth + 1) : null;
    if (receiver && !receiver.isStatic) {
      if (["IntStream", "LongStream", "DoubleStream"].includes(receiver.type.name)) return null;
      const index = lambda[1] ? lambda[1].split(",").findIndex((part) => part.trim() === name) : 0;
      const isMap = receiver.type.args.length === 2;
      // merge, computeIfPresent… nhận giá trị ở vị trí khác nhau; chỉ forEach và replaceAll của Map đúng thứ tự (khoá, giá trị).
      if (isMap) return ["forEach", "replaceAll"].includes(method!) || index === 0 ? (receiver.type.args[method === "merge" ? 1 : index] ?? null) : null;
      return receiver.type.args[0] ?? null;
    }
    if (!nearest) return null;
  }
  if (!nearest) return null;
  if (nearest[1] !== "var") return parseType(nearest[1]);
  const after = nearest.index + nearest[0].length;
  const rest = code.slice(after);
  if (rest[0] === ":") {
    const open = matching(`${code.slice(0, nearest.index)})`, nearest.index, "(", ")");
    const end = open >= 0 ? closing(code, open, "(", ")") : -1;
    const list = end > 0 ? typeBefore(scope, end, depth + 1) : null;
    return list && elementOf(scope, list.type);
  }
  if (rest[0] !== "=") return null;
  const semicolon = code.indexOf(";", after);
  if (semicolon === -1) return null;
  const made = /^=\s*new\s+([A-Z][\w.]*\s*(?:<[^;(){}]*>)?(?:\s*\[)?)/.exec(rest);
  if (made) return parseType(made[1].replace("[", "[]"));
  return typeBefore(scope, semicolon, depth + 1)?.type ?? null;
}

export const show = (type: Type | null): string => (type ? type.name + (type.args.length ? `<${type.args.map(show).join(", ")}>` : "") + "[]".repeat(type.dims) : "");
