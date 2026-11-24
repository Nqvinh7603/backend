import { describe, expect, it } from "vitest";
import { parseLab, plainStep } from "./parse";

const post = `# Bài

::::lab
**Nhiệm vụ:** Viết value object \`Money\` cho MiniWallet.

**Tự viết:** \`Money\`, \`equals\` · **Được nhờ agent:** \`pom.xml\`.

1. Tạo \`Money(BigDecimal amount, String currency)\`.
2. Viết \`equals\`:
   \`\`\`java
   record A() {}
   \`\`\`
3. Chạy \`mvn test\`.

### Kết quả phải thấy
\`\`\`text
size : 1
\`\`\`

### Thử phá
Bỏ \`final\` ở \`amount\`.

### Agent hỏi lại bạn
- Câu một?
- Câu hai?
- Câu ba?
::::
`;

describe("parseLab", () => {
  it("splits task, write-yourself line, steps and the three closing sections", () => {
    const lab = parseLab(post)!;
    expect(lab.task).toBe("Viết value object `Money` cho MiniWallet.");
    expect(lab.writeYourself).toContain("`pom.xml`");
    expect(lab.steps).toHaveLength(3);
    expect(lab.steps[1]).toContain("record A() {}");
    expect(lab.expected).toBe("```text\nsize : 1\n```");
    expect(lab.breakIt).toBe("Bỏ `final` ở `amount`.");
    expect(lab.questions).toEqual(["Câu một?", "Câu hai?", "Câu ba?"]);
  });

  it("reads the English headings", () => {
    const lab = parseLab("::::lab\n**Task:** Do it.\n\n1. One\n\n### What you should see\nok\n\n### Break it\nbad\n\n### Questions the agent asks you\n- Why?\n::::")!;
    expect(lab).toMatchObject({ task: "Do it.", steps: ["One"], expected: "ok", breakIt: "bad", questions: ["Why?"] });
  });

  it("returns undefined for a post without a lab", () => {
    expect(parseLab("# Không có lab")).toBeUndefined();
  });

  it("gives a plain first line for the Today page", () => {
    expect(plainStep("Tạo `Money` **ngay**:\nchi tiết")).toBe("Tạo Money ngay:");
  });
});
