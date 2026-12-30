import remarkDirective from "remark-directive";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import { expect, test, vi } from "vitest";
import { remarkBlocks } from "./markdown";

vi.mock("server-only", () => ({}));

const html = async (source: string) => String(await unified().use(remarkParse).use(remarkDirective).use(remarkBlocks).use(remarkRehype).use(rehypeStringify).process(source));

test("the bold sentence right under an H2 is marked as the key line", async () => {
  expect(await html("## Mục\n\n**Câu `chính`.**\n\nChữ.")).toContain('<p class="key-line"><strong>');
});

test("a bold opener inside a paragraph, or bold text elsewhere, is left alone", async () => {
  expect(await html("## Mục\n\n**Đậm** rồi chữ.\n\n**Đậm một mình.**")).not.toContain("key-line");
});
