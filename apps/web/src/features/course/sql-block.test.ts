import type { Root } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import remarkDirective from "remark-directive";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { expect, test, vi } from "vitest";
import { renderChapter } from "./server/render";
import { parseSqlBlock } from "./sql-block";

vi.mock("server-only", () => ({}));

const fence = (code: string, meta = "") => `\`\`\`sql${meta}\n${code}\n\`\`\``;
const block = (...inside: string[]) => [':::sql{title="Đơn đã trả tiền"}', ...inside, ":::"].join("\n");
const parse = (source: string) => parseSqlBlock((unified().use(remarkParse).use(remarkDirective).parse(source) as Root).children[0] as ContainerDirective);

test("Given a query with a setup, Then they are told apart whatever their order", () => {
  const [setup, query] = [fence("CREATE TABLE t (id int);", " setup"), fence("SELECT *\nFROM t")];
  for (const source of [block(setup, query), block(query, setup)]) expect(parse(source)).toMatchObject({ title: "Đơn đã trả tiền", setup: "CREATE TABLE t (id int);", query: "SELECT *\nFROM t", rest: [] });
});

test("Given no setup or no title, Then the block still runs; given no query, Then it is not a runnable block", () => {
  expect(parse(block(fence("SELECT 1")))).toMatchObject({ setup: "", query: "SELECT 1" });
  expect(parse([":::sql", fence("SELECT 1"), ":::"].join("\n"))?.title).toBe("SQL");
  expect(parse(block(fence("CREATE TABLE t (id int);", " setup")))).toBeNull();
  expect(parse(block("Chỉ có chữ."))).toBeNull();
});

test("Given the page before any script, Then the query reads as a code block, the setup is folded, and the raw SQL is kept for the runner", async () => {
  const query = `SELECT '<b>' AS "a"\nFROM orders\nWHERE id < 3 AND id > 1`;
  const { html, headings } = await renderChapter(`## Mục\n\n${block(fence("CREATE TABLE t (id int);", " setup"), fence(query))}\n\nChữ sau.`, {});
  expect(html).toContain('class="sql-block" data-sql-block');
  expect(html).toContain('<span class="code-title">Đơn đã trả tiền</span>');
  expect(html).toContain(`data-query="SELECT &#x27;<b>&#x27; AS &#x22;a&#x22;\nFROM orders\nWHERE id < 3 AND id > 1"`);
  expect(html).toMatch(/<div data-sql-editor=""><\/div><div data-sql-tools=""><\/div><details class="sql-setup">\s*<summary>/);
  expect(html.match(/class="code-window"/g)).toHaveLength(2);
  expect(html).not.toContain(":::");
  expect(headings).toHaveLength(1);
});

test("Given a block inside a folded answer, or one without a query, Then nothing is lost", async () => {
  const nested = await renderChapter(`::::deep[Đáp án]\n${block(fence("SELECT 1"))}\n::::`, {});
  expect(nested.html).toMatch(/<details class="deep">[\s\S]*data-sql-block[\s\S]*<\/details>/);
  expect((await renderChapter(block("Chỉ có chữ."), {})).html).toContain("Chỉ có chữ.");
});
