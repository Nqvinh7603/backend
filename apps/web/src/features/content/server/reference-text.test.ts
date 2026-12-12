import { describe, expect, it } from "vitest";
import { MAX_REFERENCE, referenceText } from "./reference-text";

describe("referenceText", () => {
  it("Given a question body, When the reference is built, Then the key card and the 3 points stay and mermaid goes", () => {
    const body = ["## Trả lời ngắn", "", "**ACID** là bốn lời hứa.", "", "```mermaid", "flowchart TD", "  A --> B", "```", "", "", "", "**3 ý phải nói:**", "", "1. WAL", "", "```java", "int x = 1;", "```", "![sơ đồ](/a.png)"].join("\n");
    const text = referenceText(body);
    expect(text).toContain("**ACID** là bốn lời hứa.");
    expect(text).toContain("**3 ý phải nói:**");
    expect(text).toContain("int x = 1;");
    expect(text).not.toContain("flowchart");
    expect(text).not.toContain("![sơ đồ]");
    expect(text).not.toMatch(/\n{3,}/);
  });

  it("Given a huge body, Then it is cut", () => {
    expect(referenceText("x".repeat(MAX_REFERENCE * 2))).toHaveLength(MAX_REFERENCE);
  });
});
