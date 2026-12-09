"use client";

import { FileCode2, Folder } from "lucide-react";
import { cn } from "@/lib/utils";
import { fileSummary, fileTree } from "./review-model";
import type { ReviewStrings } from "./strings";
import type { GradedReview, Mark, ReviewFile } from "./types";

type Props = {
  files: ReviewFile[];
  marks: Mark[];
  result: GradedReview | null;
  active: string | null;
  t: ReviewStrings;
  onPick: (path: string) => void;
  className?: string;
};

// Cây file của PR như GitHub (gom theo thư mục, bỏ phần thư mục chung). Mỗi file: +/−, số nhận xét của mình; sau khi chấm,
// số lỗi bỏ sót trong file. Bấm để cuộn tới file (và mở lại nếu đang thu gọn).
export function FileTree({ files, marks, result, active, t, onPick, className }: Props) {
  const { root, groups } = fileTree(files.map((f) => f.path));
  return (
    <nav aria-label={t.filesNav} className={className}>
      {root && (
        <p className="truncate px-2 pb-1 font-mono text-tag text-muted-foreground" title={root}>
          {root}/
        </p>
      )}
      <ul className="space-y-0.5">
        {groups.map((group) => (
          <li key={group.dir || "."}>
            {group.dir && (
              <p className="flex h-7 items-center gap-1.5 px-2 font-mono text-meta text-muted-foreground">
                <Folder className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{group.dir}</span>
              </p>
            )}
            <ul>
              {group.files.map(({ path, name }) => {
                const file = files.find((f) => f.path === path)!;
                const summary = fileSummary(path, marks, result);
                const isActive = active === path;
                return (
                  <li key={path}>
                    <button
                      type="button"
                      onClick={() => onPick(path)}
                      aria-current={isActive ? "location" : undefined}
                      title={path}
                      className={cn(
                        "flex min-h-8 w-full cursor-pointer items-center gap-1.5 py-1 pr-2 text-left transition-colors duration-150 hover:bg-item-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none",
                        group.dir ? "pl-6" : "pl-2",
                        isActive && "bg-item-hover shadow-[inset_2px_0_0_var(--primary)]",
                      )}
                    >
                      <FileCode2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className={cn("min-w-0 flex-1 truncate font-mono text-meta", isActive ? "font-semibold text-foreground" : "text-foreground")}>{name}</span>
                      {result ? (
                        summary.missed > 0 && <span className="shrink-0 text-tag font-semibold text-destructive">{t.fileMissed(summary.missed)}</span>
                      ) : (
                        summary.marks > 0 && (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center bg-primary px-1 text-tag font-semibold text-primary-foreground tabular-nums" aria-label={t.fileMarks(summary.marks)}>
                            {summary.marks}
                          </span>
                        )
                      )}
                      <span className="shrink-0 font-mono text-tag tabular-nums">
                        <span className="text-diff-add-fg">+{file.additions}</span> <span className="text-diff-del-fg">−{file.deletions}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}
