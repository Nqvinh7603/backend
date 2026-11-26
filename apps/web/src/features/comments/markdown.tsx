import type { Nodes, RootContent } from "mdast";
import type { ReactNode } from "react";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

// Markdown của bình luận: một tập con an toàn, dựng thẳng thành phần tử React (không HTML thô, không dangerouslySetInnerHTML).
// Được: đoạn, xuống dòng, đậm, nghiêng, gạch, code trong dòng, khối code, danh sách, trích dẫn, link http(s).
// Bỏ: HTML (hiện nguyên văn như chữ), ảnh (hiện chữ thay thế), tiêu đề (thành đoạn đậm), bảng, link javascript:/data:.
const parser = unified().use(remarkParse).use(remarkGfm);

export const MAX_RENDER_DEPTH = 12;

export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}

export function CommentMarkdown({ source, className }: { source: string; className?: string }) {
  const tree = parser.parse(source);
  return <div className={className}>{renderChildren(tree.children, 0, "r")}</div>;
}

function renderChildren(nodes: RootContent[], depth: number, prefix: string): ReactNode[] {
  return nodes.map((node, index) => render(node, depth, `${prefix}.${index}`));
}

function textOf(node: Nodes): string {
  if ("value" in node && typeof node.value === "string") return node.value;
  if ("children" in node) return (node.children as Nodes[]).map(textOf).join("");
  return "";
}

function render(node: RootContent, depth: number, key: string): ReactNode {
  // Lồng quá sâu (> > > > …): chỉ còn chữ.
  if (depth > MAX_RENDER_DEPTH) return textOf(node);
  const children = "children" in node ? renderChildren(node.children as RootContent[], depth + 1, key) : null;
  switch (node.type) {
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "heading":
      return (
        <p key={key}>
          <strong>{children}</strong>
        </p>
      );
    case "text":
      return node.value;
    case "strong":
      return <strong key={key}>{children}</strong>;
    case "emphasis":
      return <em key={key}>{children}</em>;
    case "delete":
      return <del key={key}>{children}</del>;
    case "inlineCode":
      return <code key={key}>{node.value}</code>;
    case "code":
      return (
        <pre key={key}>
          <code>{node.value}</code>
        </pre>
      );
    case "break":
      return <br key={key} />;
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "list":
      return node.ordered ? <ol key={key}>{children}</ol> : <ul key={key}>{children}</ul>;
    case "listItem":
      return <li key={key}>{children}</li>;
    case "link": {
      const href = safeHref(node.url);
      return href ? (
        <a key={key} href={href} rel="nofollow ugc noopener noreferrer" target="_blank">
          {children}
        </a>
      ) : (
        <span key={key}>{children}</span>
      );
    }
    case "image":
      return node.alt ? `[${node.alt}]` : "";
    case "html":
      return node.value;
    case "thematicBreak":
      return <hr key={key} />;
    default:
      // Bảng, chú thích, định nghĩa link…: chỉ giữ chữ.
      return textOf(node) ? <p key={key}>{textOf(node)}</p> : null;
  }
}
