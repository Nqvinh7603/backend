import { CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { java } from "@codemirror/lang-java";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { describe, expect, it } from "vitest";
import { importFor, javaCompletions } from "./java";
import { LIBRARY } from "./java-types";
import { sqlCompletions } from "./sql";
import type { Suggestion } from "./suggest";

// "|" trong code là chỗ con trỏ.
const at = (text: string) => ({ doc: text.replace("|", ""), pos: text.indexOf("|") });
const javaAt = (text: string, isExplicit = false) => {
  const { doc, pos } = at(text);
  const state = EditorState.create({ doc, extensions: [java()] });
  return { state, result: javaCompletions("vi")(new CompletionContext(state, pos, isExplicit)) as CompletionResult | null };
};
const labels = (result: CompletionResult | null) => (result?.options ?? []).map((item) => item.label);
const find = (result: CompletionResult | null, label: string, detail?: string) => result!.options.find((item) => item.label === label && (detail === undefined || item.detail === detail)) as Suggestion;
// Chọn một gợi ý, trả về code sau khi chèn với "|" ở chỗ con trỏ.
const accept = (text: string, label: string) => {
  const { state, result } = javaAt(text);
  let next = state;
  const view = { state, dispatch: (transaction: { state: EditorState }) => (next = transaction.state) } as unknown as EditorView;
  const item = find(result, label);
  (item.apply as (view: EditorView, item: Suggestion, from: number, to: number) => void)(view, item, result!.from, at(text).pos);
  const head = next.selection.main.head;
  return `${next.sliceDoc(0, head)}|${next.sliceDoc(head)}`;
};
const main = (body: string, imports = "") => `${imports}record Order(String id, long amount) {\n    boolean isBig() { return amount > 100; }\n}\n\nvoid main() {\n${body}\n}\n`;

describe("Java suggestions after a dot", () => {
  const cases: [string, string, string[], string[]][] = [
    ["a String variable", `String name = "An";\nname.|`, ["length", "toUpperCase", "substring"], ["add", "valueOf"]],
    ["a String literal", `"abc".|`, ["length"], ["size"]],
    ["a List", `List<Order> orders = new ArrayList<>();\norders.|`, ["add", "stream", "size"], ["length", "of"]],
    ["a var made with new", `var map = new HashMap<String, Integer>();\nmap.|`, ["put", "merge", "getOrDefault"], ["add"]],
    ["the element type of a List", `List<Order> orders = List.of();\norders.get(0).|`, ["id", "amount", "isBig"], ["size"]],
    ["the loop variable", `List<Order> orders = List.of();\nfor (var o : orders) { o.| }`, ["id", "isBig"], ["size"]],
    ["a lambda parameter", `List<Order> orders = List.of();\norders.stream().filter(o -> o.|)`, ["amount", "isBig"], ["filter"]],
    ["the values of a Map entry", `Map<String, List<Order>> byDay = new HashMap<>();\nfor (var e : byDay.entrySet()) { e.getValue().| }`, ["add", "size"], ["getKey"]],
    ["a chain over several lines", `List<Order> orders = List.of();\norders.stream()\n    .filter(Order::isBig)\n    .|`, ["map", "toList", "collect"], ["add"]],
    ["a class name", `Math.|`, ["max", "floorMod"], ["equals"]],
    ["an array", `int[] numbers = {1, 2};\nnumbers.|`, ["length"], ["size"]],
    ["one cell of an array", `String[] words = {"a"};\nwords[0].|`, ["length", "charAt"], ["size"]],
    ["an object just created", `new StringBuilder().|`, ["append", "reverse"], ["add"]],
  ];
  it.each(cases)("Given %s, Then its own members are listed", (_name, body, present, absent) => {
    const list = labels(javaAt(main(body)).result);
    expect(list).toEqual(expect.arrayContaining(present));
    for (const label of absent) expect(list).not.toContain(label);
  });

  it("Given the return type depends on the element, Then the list shows the real type", () => {
    expect(find(javaAt(main("List<Order> orders = List.of();\norders.|")).result, "get").meta).toBe("Order");
  });

  it("Given an unknown receiver, a number, a string or a comment, Then nothing pops up", () => {
    for (const body of ["mystery.|", "double d = 1.|", 'String s = "a.b|";', "// orders.a|"]) expect(javaAt(main(body)).result).toBeNull();
  });
});

describe("Java suggestions while typing a word", () => {
  it("Then variables, methods, keywords, snippets and classes are offered, own names first", () => {
    const { result } = javaAt(main("int total = 0;\nList<Order> orders = List.of();\nt|"));
    expect(labels(result)).toEqual(expect.arrayContaining(["total", "orders", "while", "sout", "TreeMap", "Order"]));
    expect(find(result, "total").boost!).toBeGreaterThan(find(result, "TreeMap").boost ?? 0);
  });

  it("Given a name is being chosen for a variable, Then it stays quiet", () => {
    expect(javaAt(main("int so|")).result).toBeNull();
    expect(javaAt(main("List<String> ten|")).result).toBeNull();
  });

  it("Given a class from the library is accepted, Then its import is added once, in the right place", () => {
    expect(accept("void main() {\n    Array|\n}\n", "ArrayList")).toBe("import java.util.ArrayList;\n\nvoid main() {\n    ArrayList|\n}\n");
    expect(accept("import java.util.List;\n\nvoid main() {\n    Array|\n}\n", "ArrayList")).toBe("import java.util.List;\nimport java.util.ArrayList;\n\nvoid main() {\n    ArrayList|\n}\n");
    expect(accept("package demo;\n\nclass Main {\n    Array|\n}\n", "ArrayList")).toBe("package demo;\n\nimport java.util.ArrayList;\n\nclass Main {\n    ArrayList|\n}\n");
  });

  it.each(["import java.util.*;\n", "import java.util.ArrayList;\n", "import module java.base;\n"])("Given %j is there, Then no import is added", (line) => {
    expect(importFor(`${line}void main() {}`, LIBRARY.get("ArrayList")!)).toBeNull();
  });

  it("Given an import only appears in a comment, Then it does not count", () => {
    expect(importFor("// import java.util.ArrayList;\nvoid main() {}", LIBRARY.get("ArrayList")!)).not.toBeNull();
  });

  it("Given `new`, Then only classes that can be created are offered, with brackets", () => {
    const { result } = javaAt(main("List<String> a = new |", "import java.util.*;\n"), true);
    expect(labels(result)).toContain("ArrayList");
    expect(labels(result)).not.toContain("List");
    expect(labels(result)).not.toContain("while");
    expect(accept("import java.util.*;\nvoid main() { var a = new Array|; }", "ArrayDeque")).toBe("import java.util.*;\nvoid main() { var a = new ArrayDeque<>()|; }");
  });

  it("Given a method with parameters, Then the caret lands between the brackets", () => {
    expect(accept('void main() { "a".sub| }', "substring")).toBe('void main() { "a".substring(|) }');
    expect(accept('void main() { "a".le| }', "length")).toBe('void main() { "a".length()| }');
    expect(accept('void main() { "a".sub|(1) }', "substring")).toBe('void main() { "a".substring|(1) }');
  });
});

const TABLES = [
  { name: "users", isMain: true, columns: [{ name: "id", type: "integer" }, { name: "full_name", type: "text" }] },
  { name: "orders", isMain: true, columns: [{ name: "id", type: "integer" }, { name: "user_id", type: "integer" }, { name: "created_at", type: "timestamp with time zone" }] },
  { name: "wallets", columns: [{ name: "id", type: "integer" }, { name: "balance", type: "bigint" }] },
];
const sqlAt = (text: string, isExplicit = false) => {
  const { doc, pos } = at(text);
  return sqlCompletions(TABLES, "vi")(new CompletionContext(EditorState.create({ doc }), pos, isExplicit)) as CompletionResult | null;
};

describe("SQL suggestions", () => {
  it("Given FROM or JOIN, Then the real tables are offered", () => {
    expect(labels(sqlAt("SELECT * FROM u|"))).toEqual(expect.arrayContaining(["users", "orders", "wallets"]));
    expect(labels(sqlAt("SELECT * FROM users u JOIN |", true))).toContain("orders");
    expect(labels(sqlAt("SELECT * FROM u|"))).not.toContain("SELECT");
  });

  it("Given an alias and a dot, Then the columns of that table are offered with their type", () => {
    const result = sqlAt("SELECT o.| FROM users u JOIN orders o ON o.user_id = u.id");
    expect(labels(result)).toEqual(["id", "user_id", "created_at"]);
    expect(find(result, "created_at").meta).toBe("timestamptz");
  });

  it("Given two tables share a column, Then it is only offered with an alias", () => {
    const list = labels(sqlAt("SELECT i| FROM users u JOIN orders o ON o.user_id = u.id"));
    expect(list).toEqual(expect.arrayContaining(["u.id", "o.id", "full_name", "user_id"]));
    expect(list).not.toContain("id");
  });

  it("Given no FROM yet, Then the columns of the tables of the exercise are offered", () => {
    const list = labels(sqlAt("SELECT f|"));
    expect(list).toEqual(expect.arrayContaining(["full_name", "SUM", "FROM"]));
    expect(list).not.toContain("balance");
  });

  it("Given WITH and a subquery, Then their output columns are known", () => {
    expect(labels(sqlAt("WITH totals AS (SELECT user_id, COUNT(*) AS orders_count FROM orders GROUP BY user_id) SELECT t.| FROM totals t"))).toEqual(["user_id", "orders_count"]);
    expect(labels(sqlAt("SELECT x.| FROM (SELECT id AS code FROM users) x"))).toEqual(["code"]);
    expect(labels(sqlAt("WITH totals AS (SELECT 1 AS n) SELECT * FROM t|"))).toContain("totals");
  });

  it("Given a string, a comment, a number or a new alias, Then it stays quiet", () => {
    for (const text of ["SELECT 'a|'", "SELECT 1 -- from u|", "SELECT 10|", "SELECT id AS ten|"]) expect(sqlAt(text)).toBeNull();
  });
});
