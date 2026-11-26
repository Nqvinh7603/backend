import { describe, expect, it } from "vitest";
import { withSourceLine } from "./code-copy";

describe("source line on code copied from Pro answers", () => {
  it("uses // for Java and most languages", () => {
    expect(withSourceLine("int x = 1;", "java", "a@b.vn")).toBe("// SteelReed · a@b.vn\nint x = 1;");
    expect(withSourceLine("x", "", "a@b.vn").startsWith("// ")).toBe(true);
  });

  it("uses -- for SQL and # for shell / YAML", () => {
    expect(withSourceLine("select 1;", "sql", "a@b.vn")).toBe("-- SteelReed · a@b.vn\nselect 1;");
    expect(withSourceLine("ls", "bash", "a@b.vn").startsWith("# ")).toBe(true);
    expect(withSourceLine("a: 1", "YAML", "a@b.vn").startsWith("# ")).toBe(true);
  });
});
