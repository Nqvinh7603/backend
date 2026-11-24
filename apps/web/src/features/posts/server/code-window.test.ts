import rehypePrettyCode from "rehype-pretty-code";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { describe, expect, it } from "vitest";
import { languageName, rehypeCodeWindow } from "./code-window";

async function render(markdown: string) {
  const file = await unified()
    .use(remarkParse)
    .use(remarkRehype)
    .use(rehypePrettyCode, { theme: { light: "github-light-default", dark: "github-dark-default" }, keepBackground: false, defaultLang: "plaintext" })
    .use(rehypeCodeWindow)
    .use(rehypeStringify)
    .process(markdown);
  return String(file);
}

describe("code window", () => {
  it("maps aliases to short uppercase names and hides plain text", () => {
    expect(languageName("yml")).toBe("YAML");
    expect(languageName("sh")).toBe("BASH");
    expect(languageName("nginx")).toBe("NGINX");
    expect(languageName("plaintext")).toBe("");
    expect(languageName("scala")).toBe("SCALA");
  });

  it("wraps a fenced block in a bar with dots, language and a copy button", async () => {
    const html = await render("```java\nclass A {}\n```");
    expect(html).toContain('class="code-bar"');
    expect(html).toContain('class="code-lang">JAVA<');
    expect(html).toContain("data-code-copy");
    expect(html).toMatch(/code-window/);
  });

  it("shows the fence title as a file name instead of a separate caption", async () => {
    const html = await render('```yaml title="application.yml"\nserver:\n  port: 8080\n```');
    expect(html).toContain('class="code-title">application.yml<');
    expect(html).not.toContain("data-rehype-pretty-code-title");
  });
});
