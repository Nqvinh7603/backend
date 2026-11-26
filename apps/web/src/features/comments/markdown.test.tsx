import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CommentMarkdown, safeHref } from "./markdown";

const html = (source: string) => renderToStaticMarkup(<CommentMarkdown source={source} />);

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
});
