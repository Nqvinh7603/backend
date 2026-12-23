import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { parseInline, parseStatement, type Block, type Inline } from "./statement";

// Đề bài (Markdown gọn) vẽ thành React: dùng được cả ở server (trang Luyện code dựng sẵn) lẫn trong editor (đề từ API).
// Truyền `blocks` khi đã tách sẵn (ví dụ tách mục Giới hạn ra sau phần ví dụ: splitLimits).
export function StatementView({ markdown, blocks, className }: { markdown?: string; blocks?: Block[]; className?: string }) {
  return (
    <div className={cn("coderun-statement space-y-3 text-lead text-foreground/90", className)}>
      {(blocks ?? parseStatement(markdown ?? "")).map((block, index) => (
        <StatementBlock key={index} block={block} />
      ))}
    </div>
  );
}

// Một dòng chữ có `code`, **đậm**, *nghiêng* (gợi ý, lời AI).
export function InlineText({ text }: { text: string }) {
  return <>{inlines(parseInline(text))}</>;
}

export function StatementBlock({ block }: { block: Block }) {
  if (block.kind === "h") return <h3 className="pt-2 text-ui font-semibold text-foreground first:pt-0">{block.text}</h3>;
  if (block.kind === "p") return <p>{inlines(block.inlines)}</p>;
  if (block.kind === "ul")
    return (
      <ul className="list-disc space-y-1 pl-5">
        {block.items.map((item, index) => (
          <li key={index}>{inlines(item)}</li>
        ))}
      </ul>
    );
  return (
    <table className="w-full border-y border-border text-ui">
      <thead>
        <tr className="border-b border-border text-left">
          {block.head.map((cell, index) => (
            <th key={index} className="py-1.5 pr-4 text-label text-muted-foreground">
              {inlines(cell)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {block.rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, column) => (
              <td key={column} className="py-1.5 pr-4">
                {inlines(cell)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function inlines(list: Inline[]): ReactNode {
  return list.map((item, index) => {
    if (item.kind === "code")
      return (
        <code key={index} className="rounded-sm bg-muted px-1 py-px font-mono text-[0.84em]">
          {item.value}
        </code>
      );
    if (item.kind === "strong") return <strong key={index}>{item.value}</strong>;
    if (item.kind === "em") return <em key={index}>{item.value}</em>;
    return <span key={index}>{item.value}</span>;
  });
}
