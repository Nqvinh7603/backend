import "server-only";
import type { Element, Root as HastRoot } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import type { Root as MdastRoot, Paragraph, RootContent } from "mdast";
import type { ContainerDirective } from "mdast-util-directive";
import { cacheLife } from "next/cache";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkDirective from "remark-directive";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { rehypeCodeWindow } from "./code-window";

// Cú pháp riêng của bài viết, giống site Astro cũ (src/lib/callouts.mjs):
// :::summary (Nhớ nhanh), ::::deep[Tiêu đề] (Đào sâu, gập sẵn), ::::sheet / ::::lab (chỉ dùng ở trang tóm tắt, ẩn trong bài),
// :::tradeoff|pitfall|til|interview[Tiêu đề]{level=mid}. Câu hỏi phỏng vấn gập sẵn để tự kiểm tra.
export const CALLOUT_KINDS = ["tradeoff", "pitfall", "til", "interview"] as const;
const LAYOUT_KINDS = ["summary", "deep", "sheet", "lab"];

export function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function plainText(nodes: RootContent[]): string {
  return nodes.map((node) => ("value" in node ? String(node.value) : "children" in node ? plainText(node.children as RootContent[]) : "")).join("");
}

// Bật directive thì "10:15" hay "id:name" cũng thành text directive; bài chỉ dùng khối ":::", nên trả về chữ gốc.
function directiveSource(node: { name: string; children?: RootContent[]; attributes?: Record<string, string | null | undefined> | null }, marker: string) {
  const label = node.children?.length ? `[${plainText(node.children)}]` : "";
  const attributes = Object.entries(node.attributes ?? {}).map(([key, value]) => (value ? `${key}="${value}"` : key));
  return `${marker}${node.name}${label}${attributes.length ? `{${attributes.join(" ")}}` : ""}`;
}

function remarkBlocks() {
  return (tree: MdastRoot) => {
    visit(tree, (node, index, parent) => {
      if (!parent || index === undefined) return;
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

// Khối ```mermaid giữ nguyên mã nguồn trong <pre class="mermaid-source">; trình duyệt vẽ (components/mermaid-diagrams.tsx).
function remarkMermaid() {
  return (tree: MdastRoot) => {
    visit(tree, "code", (node, index, parent) => {
      if (node.lang !== "mermaid" || !parent || index === undefined) return;
      parent.children[index] = { type: "html", value: `<pre class="mermaid-source">${escapeHtml(node.value)}</pre>` };
    });
  };
}

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type Heading = { id: string; text: string; depth: 2 | 3 };

function rehypeCollectHeadings(headings: Heading[]) {
  return () => (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if ((node.tagName === "h2" || node.tagName === "h3") && node.properties?.id) {
        headings.push({ id: String(node.properties.id), text: hastToString(node), depth: node.tagName === "h2" ? 2 : 3 });
      }
    });
  };
}

export async function renderMarkdown(markdown: string): Promise<{ html: string; headings: Heading[] }> {
  "use cache";
  cacheLife("max");
  const headings: Heading[] = [];
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkDirective)
    .use(remarkBlocks)
    .use(remarkMermaid)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeSlug)
    .use(rehypeCollectHeadings(headings))
    .use(rehypePrettyCode, { theme: { light: "github-light-default", dark: "github-dark-default" }, keepBackground: false, defaultLang: "plaintext" })
    .use(rehypeCodeWindow)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(markdown);
  return { html: String(file), headings };
}
