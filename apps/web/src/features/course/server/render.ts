import "server-only";
import { createHash } from "node:crypto";
import type { Root } from "mdast";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { diagramKey } from "@/features/posts/diagram-key";
import { rehypeCodeWindow } from "@/features/posts/server/code-window";
import { PRETTY_CODE, rehypeCollectHeadings, remarkBlocks, remarkMermaid, type Heading } from "@/features/posts/server/markdown";
import { remarkSqlBlocks } from "../sql-block";

// Chữ của chương đến từ cơ sở dữ liệu, không từ repo: HTML thô thành chữ thường, link chỉ nhận http(s), mailto, đường dẫn
// trong site và neo. SVG sơ đồ do script vẽ sẵn, API đã kiểm từng phần tử khi nhận (DiagramSvg).
const SAFE_URL = /^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i;

export function remarkUntrusted() {
  return (tree: Root) => {
    visit(tree, (node, index, parent) => {
      if (node.type === "html" && parent && index !== undefined) parent.children[index] = { type: "text", value: node.value } as never;
      if ((node.type === "link" || node.type === "image" || node.type === "definition") && !SAFE_URL.test(node.url.trim())) node.url = "#";
    });
  };
}

type Rendered = { html: string; headings: Heading[] };

// Tô màu code tốn vài trăm mili giây một chương. Nhớ theo mã băm của chính chữ đó trong tiến trình: chỉ người đã được API trả
// chữ mới tính ra được khoá, và không gì ghi ra đĩa hay bộ nhớ đệm dùng chung.
const MAX_CACHED = 40;
const cache = new Map<string, Promise<Rendered>>();

export function renderChapter(body: string, diagrams: Record<string, string>): Promise<Rendered> {
  const key = createHash("sha256").update(JSON.stringify([body, diagrams])).digest("hex");
  const hit = cache.get(key);
  if (hit) return hit;
  const work = render(body, diagrams);
  cache.set(key, work);
  work.catch(() => cache.delete(key));
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return work;
}

async function render(body: string, diagrams: Record<string, string>): Promise<Rendered> {
  const headings: Heading[] = [];
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkUntrusted)
    .use(remarkSqlBlocks)
    .use(remarkBlocks)
    .use(remarkMermaid, (source: string) => (Object.hasOwn(diagrams, diagramKey(source)) ? diagrams[diagramKey(source)].trim() : null))
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeSlug)
    .use(rehypeCollectHeadings(headings))
    .use(rehypePrettyCode, PRETTY_CODE)
    .use(rehypeCodeWindow)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(body);
  return { html: String(file), headings };
}
