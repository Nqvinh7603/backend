import "server-only";
import type { Element, Root as HastRoot } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import type { Root as MdastRoot, Paragraph, RootContent } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import { cacheLife } from "next/cache";
import rehypePrettyCode, { type Options as PrettyCodeOptions } from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { rehypeCodeWindow } from "./code-window";
import { diagramKey } from "../diagram-key";
import { readDiagramSvg } from "./diagrams";
import { slugify } from "@/lib/slug";
import { remarkStripVocab } from "./vocab";

export { slugify };

// Cú pháp riêng của bài viết, giống site Astro cũ (src/lib/callouts.mjs):
// :::summary (Nhớ nhanh), ::::deep[Tiêu đề] (Đào sâu, gập sẵn), ::::sheet / ::::lab (chỉ dùng ở trang tóm tắt, ẩn trong bài),
// :::tradeoff|pitfall|til|interview[Tiêu đề]{level=mid}. Câu hỏi phỏng vấn gập sẵn để tự kiểm tra.
export const CALLOUT_KINDS = ["tradeoff", "pitfall", "til", "interview"] as const;
const LAYOUT_KINDS = ["summary", "deep", "sheet", "lab"];

function plainText(nodes: RootContent[]): string {
  return nodes.map((node) => ("value" in node ? String(node.value) : "children" in node ? plainText(node.children as RootContent[]) : "")).join("");
}

// Bật directive thì "10:15" hay "id:name" cũng thành text directive; bài chỉ dùng khối ":::", nên trả về chữ gốc.
function directiveSource(node: { name: string; children?: RootContent[]; attributes?: Record<string, string | null | undefined> | null }, marker: string) {
  const label = node.children?.length ? `[${plainText(node.children)}]` : "";
  const attributes = Object.entries(node.attributes ?? {}).map(([key, value]) => (value ? `${key}="${value}"` : key));
  return `${marker}${node.name}${label}${attributes.length ? `{${attributes.join(" ")}}` : ""}`;
}

// Câu chính của mục: đoạn ngay sau đề mục cấp 2 và chỉ có một câu in đậm. Đoạn có chữ khác ngoài phần đậm thì giữ nguyên.
function markKeyLine(node: { type: string; children?: { type: string }[]; data?: object } | undefined) {
  if (node?.type !== "paragraph" || node.children?.length !== 1 || node.children[0].type !== "strong") return;
  node.data = { ...node.data, hProperties: { className: ["key-line"] } };
}

export function remarkBlocks() {
  return (tree: MdastRoot) => {
    visit(tree, (node, index, parent) => {
      if (!parent || index === undefined) return;
      if (node.type === "heading" && node.depth === 2) {
        markKeyLine(parent.children[index + 1]);
        return;
      }
      if (node.type === "textDirective") {
        parent.children[index] = { type: "text", value: directiveSource(node, ":") } as never;
        return;
      }
      if (node.type === "leafDirective") {
        parent.children[index] = { type: "paragraph", children: [{ type: "text", value: directiveSource(node, "::") }] } as never;
        return;
      }
      if (node.type !== "containerDirective") return;
      const directive = node as ContainerDirective;
      if (directive.name === "sheet" || directive.name === "lab") {
        parent.children.splice(index, 1);
        return index;
      }
      const [head, ...others] = directive.children;
      const isLabelled = head?.type === "paragraph" && head.data && "directiveLabel" in head.data && head.data.directiveLabel === true;
      if (LAYOUT_KINDS.includes(directive.name)) {
        const isDeep = directive.name === "deep";
        directive.data = { hName: isDeep ? "details" : "aside", hProperties: { className: [isDeep ? "deep" : "summary-box"] } };
        directive.children = [
          { type: "paragraph", data: { hName: isDeep ? "summary" : "p", hProperties: { className: ["layout-title"] } }, children: isLabelled ? (head as Paragraph).children : [] },
          { type: "blockquote", data: { hName: "div", hProperties: { className: ["layout-body"] } }, children: (isLabelled ? others : directive.children) as never },
        ] as never;
        return;
      }
      if (!(CALLOUT_KINDS as readonly string[]).includes(directive.name)) return;
      const titleNodes = isLabelled ? (head as Paragraph).children : [{ type: "text" as const, value: directive.name }];
      const isInterview = directive.name === "interview";
      const level = directive.attributes?.level ?? undefined;
      directive.data = {
        hName: isInterview ? "details" : "aside",
        hProperties: { className: ["callout"], id: `${directive.name}-${slugify(plainText(titleNodes))}`, dataKind: directive.name, dataLevel: level },
      };
      directive.children = [
        { type: "paragraph", data: { hName: isInterview ? "summary" : "p", hProperties: { className: ["callout-title"], dataLevel: level } }, children: titleNodes },
        { type: "blockquote", data: { hName: "div", hProperties: { className: ["callout-body"] } }, children: (isLabelled ? others : directive.children) as never },
      ] as never;
    });
  };
}

// Khối ```mermaid thành SVG vẽ sẵn lúc build (scripts/build-diagrams.mjs), nằm trong <figure class="diagram"> (data-diagram là khoá
// file public/diagrams/<khoá>.svg, nút "Mở trong tab mới" của khung phóng to dùng); khung cuộn ngang .diagram-scroll nằm bên trong
// để nhãn Phóng to và vệt mờ mép phải đứng yên khi cuộn.
// Chưa có SVG (sơ đồ mới, chưa chạy script): hiện mã nguồn trong khung để trang vẫn dựng được; test diagrams-present
// (chạy ở CI sau bước vẽ) báo sơ đồ thiếu.
// lookup: tìm SVG theo mã nguồn; mặc định là file vẽ sẵn trong repo, chương khoá học đưa SVG kèm trong dữ liệu của nó.
export function remarkMermaid(lookup: (source: string) => string | null | undefined = readDiagramSvg) {
  return (tree: MdastRoot) => {
    visit(tree, "code", (node, index, parent) => {
      if (node.lang !== "mermaid" || !parent || index === undefined) return;
      const svg = lookup(node.value);
      const value = svg
        ? `<figure class="diagram" data-diagram="${lookup === readDiagramSvg ? diagramKey(node.value) : ""}"><div class="diagram-scroll">${svg}</div></figure>`
        : `<figure class="diagram diagram-missing"><pre>${escapeHtml(node.value)}</pre></figure>`;
      parent.children[index] = { type: "html", value };
    });
  };
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type Heading = { id: string; text: string; depth: 2 | 3 };

export function rehypeCollectHeadings(headings: Heading[]) {
  return () => (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if ((node.tagName === "h2" || node.tagName === "h3") && node.properties?.id) {
        headings.push({ id: String(node.properties.id), text: hastToString(node), depth: node.tagName === "h2" ? 2 : 3 });
      }
    });
  };
}

export const PRETTY_CODE: PrettyCodeOptions = { theme: { light: "github-light-default", dark: "github-dark-default" }, keepBackground: false, defaultLang: "plaintext" };

export async function renderMarkdown(markdown: string): Promise<{ html: string; headings: Heading[] }> {
  "use cache";
  cacheLife("max");
  const headings: Heading[] = [];
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkStripVocab)
    .use(remarkBlocks)
    .use(remarkMermaid)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeSlug)
    .use(rehypeCollectHeadings(headings))
    .use(rehypePrettyCode, PRETTY_CODE)
    .use(rehypeCodeWindow)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(markdown);
  return { html: String(file), headings };
}
