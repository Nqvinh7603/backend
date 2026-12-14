import type { Nodes, RootContent, Table, TableRow } from "mdast";
import type { ReactNode } from "react";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

// Markdown của bình luận: một tập con an toàn, dựng thẳng thành phần tử React (không HTML thô, không dangerouslySetInnerHTML).
// Được: đoạn, xuống dòng, đậm, nghiêng, gạch, code trong dòng, khối code, danh sách, trích dẫn, link http(s).
// Bỏ: HTML (hiện nguyên văn như chữ), ảnh (hiện chữ thay thế), tiêu đề (thành đoạn đậm), bảng, link javascript:/data:.
// rich (mô tả thẻ ở Bảng của tôi): thêm bảng GFM và tiêu đề #, ##, ### thành tiêu đề mục thật. Bình luận công khai không bật.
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

export function CommentMarkdown({ source, className, rich = false }: { source: string; className?: string; rich?: boolean }) {
  const tree = parser.parse(source);
  return <div className={className}>{renderChildren(tree.children, 0, "r", rich)}</div>;
}

function renderChildren(nodes: RootContent[], depth: number, prefix: string, rich: boolean): ReactNode[] {
  return nodes.map((node, index) => render(node, depth, `${prefix}.${index}`, rich));
}

// Tiêu đề trong mô tả nằm dưới h3 "Mô tả" của hộp thoại thẻ, nên # bắt đầu từ h4.
const HEADING = [
  { Tag: "h4", className: "mt-2 text-item text-foreground first:mt-0" },
  { Tag: "h5", className: "mt-2 text-desc font-semibold text-foreground first:mt-0" },
  { Tag: "h6", className: "mt-1 text-desc font-semibold text-foreground first:mt-0" },
] as const;

// Bảng GFM: khung cuộn ngang riêng để bảng rộng không đẩy cột; ô chỉ chứa nút trong dòng (chữ, đậm, nghiêng, code, link đã lọc).
// wrap-normal: trong ô không bẻ giữa từ, để cột không bị bóp còn từng ký tự khi khung cha đặt wrap-anywhere.
// Đầu cột không xuống dòng, ô thường rộng tối thiểu 8rem: bảng nhiều cột thì cuộn ngang thay vì ép chữ thành cột dọc.
function renderTable(node: Table, depth: number, key: string): ReactNode {
  const [head, ...body] = node.children;
  const cells = (row: TableRow, rowKey: string, header: boolean) =>
    row.children.map((cell, index) => {
      const Cell = header ? "th" : "td";
      const align = node.align?.[index];
      return (
        <Cell key={`${rowKey}.${index}`} scope={header ? "col" : undefined} style={align ? { textAlign: align } : undefined} className={header ? "border border-border bg-muted px-3 py-1.5 text-left align-top font-semibold whitespace-nowrap" : "min-w-32 border border-border px-3 py-1.5 text-left align-top"}>
          {renderChildren(cell.children, depth + 2, `${rowKey}.${index}`, true)}
        </Cell>
      );
    });
  return (
    <div key={key} className="max-w-full overflow-x-auto">
      <table className="min-w-full border-collapse wrap-normal">
        {head && (
          <thead>
            <tr>{cells(head, `${key}.h`, true)}</tr>
          </thead>
        )}
        <tbody>
          {body.map((row, index) => (
            <tr key={`${key}.${index}`}>{cells(row, `${key}.${index}`, false)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function textOf(node: Nodes): string {
  if ("value" in node && typeof node.value === "string") return node.value;
  if ("children" in node) return (node.children as Nodes[]).map(textOf).join("");
  return "";
}

function render(node: RootContent, depth: number, key: string, rich: boolean): ReactNode {
  // Lồng quá sâu (> > > > …): chỉ còn chữ.
  if (depth > MAX_RENDER_DEPTH) return textOf(node);
  const children = "children" in node ? renderChildren(node.children as RootContent[], depth + 1, key, rich) : null;
  switch (node.type) {
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "heading": {
      if (rich) {
        const { Tag, className } = HEADING[Math.min(node.depth, HEADING.length) - 1];
        return (
          <Tag key={key} className={className}>
            {children}
          </Tag>
        );
      }
      return (
        <p key={key}>
          <strong>{children}</strong>
        </p>
      );
    }
    case "table":
      return rich ? renderTable(node, depth, key) : textOf(node) ? <p key={key}>{textOf(node)}</p> : null;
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
