import type { ComponentProps } from "react";
import { communityHref, type CommunitySurface } from "@/lib/community";

// Link mời Discord, mở tab mới. Thẻ <a> thường trỏ vào /api/go/discord: API đếm lượt bấm rồi chuyển tới Discord,
// nên link này không cần JavaScript hay biết ai đang đăng nhập.
// Thuộc tính <a> khác (title, aria-label) đi thẳng xuống thẻ.
type Props = Omit<ComponentProps<"a">, "href" | "target" | "rel"> & { surface: CommunitySurface; newTabLabel?: string };

export function CommunityLink({ surface, children, newTabLabel, ...rest }: Props) {
  return (
    <a {...rest} href={communityHref(surface)} target="_blank" rel="noopener">
      {children}
      {newTabLabel && <span className="sr-only"> {newTabLabel}</span>}
    </a>
  );
}
