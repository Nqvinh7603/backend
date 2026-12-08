import type { ReactNode } from "react";
import { communityHref, type CommunitySurface } from "@/lib/community";

// Link mời Discord, mở tab mới. Thẻ <a> thường trỏ vào /api/go/discord: API đếm lượt bấm rồi chuyển tới Discord,
// nên link này không cần JavaScript hay biết ai đang đăng nhập.
export function CommunityLink({ surface, className, children, newTabLabel }: { surface: CommunitySurface; className?: string; children: ReactNode; newTabLabel?: string }) {
  return (
    <a href={communityHref(surface)} target="_blank" rel="noopener" className={className}>
      {children}
      {newTabLabel && <span className="sr-only"> {newTabLabel}</span>}
    </a>
  );
}
