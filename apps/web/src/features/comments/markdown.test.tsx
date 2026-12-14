import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommentMarkdown, safeHref } from "./markdown";

const html = (source: string) => renderToStaticMarkup(<CommentMarkdown source={source} />);
const rich = (source: string) => renderToStaticMarkup(<CommentMarkdown source={source} rich />);
const TABLE = "| Service | Port |\n| :-- | --: |\n| **api** `v2` | 8080 |\n| [docs](https://spring.io/guides) | [x](javascript:alert(1)) |";

describe("comment markdown", () => {
  it("Given the allowed subset, Then it renders emphasis, code spans and blocks, lists and quotes", () => {
    const out = html("**bold** _it_ ~~gone~~ `x = 1`\n\n```java\nint a;\n```\n\n- one\n- two\n\n> quote");
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain("<em>it</em>");
    expect(out).toContain("<del>gone</del>");
    expect(out).toContain("<code>x = 1</code>");
    expect(out).toContain("<pre><code>int a;</code></pre>");
    expect(out).toContain("<ul><li>");
    expect(out).toContain("<blockquote>");
  });

  it("Given raw HTML, Then it is shown as escaped text, never as markup", () => {
    const out = html('<script>alert(1)</script> <img src=x onerror="alert(1)"> <b>hi</b>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).not.toContain("<b>");
    expect(out).toContain("&lt;script&gt;");
  });

  it("Given dangerous link protocols, Then the link is dropped and only its text stays", () => {
    for (const url of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", "/relative"]) {
      const out = html(`[click](${url})`);
      expect(out).not.toContain("<a");
      expect(out).toContain("click");
    }
  });

  it("Given an http(s) link, Then it opens in a new tab with nofollow ugc", () => {
    const out = html("[docs](https://spring.io/guides)");
    expect(out).toContain('href="https://spring.io/guides"');
    expect(out).toContain('rel="nofollow ugc noopener noreferrer"');
    expect(out).toContain('target="_blank"');
  });

  it("Given images and headings, Then images become alt text and headings plain bold paragraphs", () => {
    const out = html("# Title\n\n![tracker](https://evil.example/p.gif)");
    expect(out).not.toContain("<h1");
    expect(out).not.toContain("<img");
    expect(out).toContain("<strong>Title</strong>");
    expect(out).toContain("[tracker]");
  });

  it("Given deeply nested quotes, Then rendering stops nesting and keeps the text", () => {
    const out = html(`${"> ".repeat(40)}deep`);
    expect(out).toContain("deep");
    expect((out.match(/<blockquote>/g) ?? []).length).toBeLessThanOrEqual(13);
  });

  it("safeHref accepts only http and https", () => {
    expect(safeHref("https://a.example/x")).toBe("https://a.example/x");
    expect(safeHref("mailto:a@b.c")).toBeNull();
    expect(safeHref("javascript:void(0)")).toBeNull();
  });

  it("Given a GFM table in a comment, Then it stays plain text (tables are only for board descriptions)", () => {
    const out = html(TABLE);
    expect(out).not.toContain("<table");
    expect(out).toContain("Service");
  });

  it("Given rich mode and a GFM table, Then it renders header and body cells with inline nodes inside a scroll box", () => {
    const out = rich(TABLE);
    expect(out).toMatch(/<div class="[^"]*overflow-x-auto[^"]*"><table/);
    expect((out.match(/<th /g) ?? []).length).toBe(2);
    expect((out.match(/<td /g) ?? []).length).toBe(4);
    expect(out).toMatch(/<th scope="col"[^>]*>Service<\/th>/);
    expect(out).toContain("<strong>api</strong> <code>v2</code>");
    expect(out).toMatch(/<td style="text-align:right"[^>]*>8080<\/td>/);
    expect(out).toContain('<a href="https://spring.io/guides" rel="nofollow ugc noopener noreferrer" target="_blank">docs</a>');
  });

  it("Given rich mode and a javascript: link in a table cell, Then the link is dropped and only its text stays", () => {
    const out = rich(TABLE);
    expect(out).not.toContain("javascript:");
    expect((out.match(/<a /g) ?? []).length).toBe(1);
    expect(out).toContain("<span>x</span>");
  });

  it("Given rich mode and raw HTML in a table cell, Then it is escaped text", () => {
    const out = rich("| a |\n| - |\n| <img src=x onerror=alert(1)> |");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;img");
  });

  it("Given rich mode, Then #, ## and ### become section headings below the dialog's h3", () => {
    const out = rich("# One\n\ntext\n\n## Two\n\n### Three\n\n###### Six");
    expect(out).toMatch(/<h4 class="[^"]*">One<\/h4>/);
    expect(out).toMatch(/<h5 class="[^"]*">Two<\/h5>/);
    expect(out).toMatch(/<h6 class="[^"]*">Three<\/h6>/);
    expect(out).toMatch(/<h6 class="[^"]*">Six<\/h6>/);
    expect(out).not.toContain("<h1");
  });
});
