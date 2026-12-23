import type { ReactNode } from "react";
import { MemberLink } from "@/features/access/member-link";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { TopicArt, type TopicArtId } from "./topic-art";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";
import "./fill-tile.css";

// Mực dâng đúng tỉ lệ thật; phần vừa bắt đầu vẫn thấy một vạch mỏng.
export const fillOf = (count: number, total: number) => (count > 0 && total > 0 ? Math.max(0.05, Math.min(1, count / total)) : 0);

// Ô tiến độ có hình (cùng ngôn ngữ với "Hệ thống của bạn" ở trang chủ): chưa bắt đầu là nét đứt, đã bắt đầu là mảng đặc có mực dâng.
export function FillTile({ cover, art, title, count, total, unit, href, label, children }: { cover: CoverId; art: TopicArtId; title: string; count: number; total: number; unit: string; href: string; label: string; children?: ReactNode }) {
  return (
    <MemberLink href={href} aria-label={label} data-nb-book={cover} data-started={count > 0 || undefined} className="ft">
      <span className="ft-level" style={{ transform: `translateY(${(1 - fillOf(count, total)) * 100}%)` }} aria-hidden="true" />
      <TopicArt art={art} className="ft-art" />
      <span className="ft-title">{title}</span>
      <span className="ft-count">
        <span className="ft-number">{count}</span>
        <span className="ft-unit">{unit}</span>
      </span>
      {children}
    </MemberLink>
  );
}
