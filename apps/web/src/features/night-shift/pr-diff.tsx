import { useMemo } from "react";
import { cn } from "@/lib/utils";
import type { NightPr } from "./bank";
import { parseDiff, tokenize } from "./game";
import type { NightStrings } from "./strings";

// Diff của một PR: dòng dài xuống dòng trong khung, không cuộn ngang; phần xuống dòng thụt hơn đầu dòng hai ký tự (hang).
// Dấu + / − đọc thành "Thêm" / "Xoá" cho trình đọc màn hình.
export function PrDiff({ pr, t }: { pr: NightPr; t: NightStrings }) {
  const lines = useMemo(() => parseDiff(pr.diff).map((line) => ({ ...line, hang: line.text.search(/\S|$/) + 2, tokens: tokenize(line.text, pr.kind) })), [pr]);
  return (
    <figure className="min-w-0">
      <figcaption className="border-y border-border bg-muted px-4 py-2 font-mono text-meta text-muted-foreground wrap-anywhere">
        <span className="sr-only">{t.diffLabel(pr.file)}</span>
        <span aria-hidden>{pr.file}</span>
      </figcaption>
      <div className="diff-code py-2 font-mono text-meta leading-5 text-foreground" translate="no">
        {lines.map((line, index) => (
          <div key={index} className={cn("flex pr-3", line.kind === "add" && "bg-diff-add", line.kind === "del" && "bg-diff-del")}>
            <span className={cn("w-7 shrink-0 select-none text-center", line.kind === "add" ? "text-diff-add-fg" : "text-diff-del-fg")} aria-hidden>
              {line.kind === "add" ? "+" : line.kind === "del" ? "−" : ""}
            </span>
            {line.kind !== "same" && <span className="sr-only">{line.kind === "add" ? t.added : t.removed}</span>}
            <code className="min-w-0 flex-1 font-mono whitespace-pre-wrap wrap-anywhere" style={{ paddingLeft: `${line.hang}ch`, textIndent: `-${line.hang}ch` }}>
              {line.tokens.map((token, i) => (
                <span key={i} className={token.className}>
                  {token.text}
                </span>
              ))}
              {line.text === "" && " "}
            </code>
          </div>
        ))}
      </div>
    </figure>
  );
}
