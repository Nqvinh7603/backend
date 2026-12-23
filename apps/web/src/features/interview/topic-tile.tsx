import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { cn } from "@/lib/utils";
import { TopicArt, type TopicArtId } from "./topic-art";
import "@/components/page-stage.css";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";

// Ô chủ đề nền nhạt (tile-surface.css), có hình: tên, vài chủ đề bên trong (note, từ 640px), số lớn, đơn vị. Là link thật (lọc, mở chủ đề); đang chọn thì aria-current.
export function TopicTile({ cover, art, title, note, count, unit, className, children, ...link }: { cover: CoverId; art: TopicArtId; title: string; note?: string; count?: number; unit?: string; children?: ReactNode } & ComponentProps<typeof Link>) {
  return (
    <Link prefetch={false} {...link} data-nb-book={cover} className={cn("tt", className)}>
      <TopicArt art={art} className="tt-art" />
      <span className="tt-title">{title}</span>
      {note && <span className="tt-note">{note}</span>}
      {count !== undefined && (
        <span className="tt-count">
          <span className="tt-number">{count}</span>
          {unit && <span className="tt-unit">{unit}</span>}
        </span>
      )}
      {children}
    </Link>
  );
}
