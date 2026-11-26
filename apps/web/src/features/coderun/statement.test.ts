import { describe, expect, it } from "vitest";
import { parseInline, parseStatement } from "./statement";

describe("parseStatement", () => {
  it("Given paragraphs, a list and a table, When parsed, Then each becomes its own block", () => {
    const blocks = parseStatement("Read `n` lines.\nThen **print**.\n\n- `add` x\n- `find` y\n\n| Tier | Fee |\n|---|---|\n| `VIP` | 0 |\n");
    expect(blocks.map((block) => block.kind)).toEqual(["p", "ul", "table"]);
    expect(blocks[0]).toEqual({ kind: "p", inlines: [{ kind: "text", value: "Read " }, { kind: "code", value: "n" }, { kind: "text", value: " lines. Then " }, { kind: "strong", value: "print" }, { kind: "text", value: "." }] });
    expect(blocks[2]).toEqual({ kind: "table", head: [[{ kind: "text", value: "Tier" }], [{ kind: "text", value: "Fee" }]], rows: [[[{ kind: "code", value: "VIP" }], [{ kind: "text", value: "0" }]]] });
  });

  it("Given HTML in the text, When parsed, Then it stays plain text (React escapes it)", () => {
    expect(parseInline("<img src=x onerror=alert(1)>")).toEqual([{ kind: "text", value: "<img src=x onerror=alert(1)>" }]);
  });

  it("Given single-star emphasis, When parsed, Then it becomes em", () => {
    expect(parseStatement("*a* and *b*")).toEqual([{ kind: "p", inlines: [{ kind: "em", value: "a" }, { kind: "text", value: " and " }, { kind: "em", value: "b" }] }]);
  });
});
