"use client";

import type { ReactNode } from "react";
import { reportFunnel } from "@/features/activation/funnel";
import { useCurrentUser } from "@/features/auth/current-user";
import { DISCORD_INVITE_URL, type CommunitySurface } from "@/lib/community";
import { trackCommunityClick } from "./community";

// Link mời Discord, mở tab mới. Chỉ là thẻ <a> thường (link ngoài), bấm thì báo phễu community_clicked.
export function CommunityLink({ surface, className, children, newTabLabel }: { surface: CommunitySurface; className?: string; children: ReactNode; newTabLabel?: string }) {
  const { user } = useCurrentUser();
  return (
    <a href={DISCORD_INVITE_URL} target="_blank" rel="noopener" className={className} onClick={() => trackCommunityClick(surface, Boolean(user), reportFunnel)}>
      {children}
      {newTabLabel && <span className="sr-only"> {newTabLabel}</span>}
    </a>
  );
}
