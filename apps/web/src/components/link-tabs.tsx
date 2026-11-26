import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";

export type LinkTab = { href: string; label: string; isActive: boolean; isLocked?: boolean };

type LinkLike = ComponentType<React.ComponentProps<typeof Link>>;

// Thanh tab dạng link (mỗi tab là một trang, có URL riêng): chữ 14px (đậm 600 ở tab đang xem), gạch chân màu nhấn ở tab đang xem, kẻ tóc dưới.
// `linkAs`: component link thay cho next/link (vd. MemberLink để khách không prefetch trang cần đăng nhập).
export function LinkTabs({ tabs, label, className, linkAs: Anchor = Link }: { tabs: LinkTab[]; label: string; className?: string; linkAs?: LinkLike }) {
  return (
    <nav aria-label={label} className={cn("scrollbar-clean flex gap-6 overflow-x-auto border-b border-border", className)}>
      {tabs.map((tab) => (
        <Anchor
          key={tab.href}
          href={tab.href}
          aria-current={tab.isActive ? "page" : undefined}
          className={cn(
            "-mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-ui font-medium whitespace-nowrap transition-colors",
            tab.isActive ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
          {tab.isLocked && <LockKeyhole className="size-3.5" aria-hidden="true" />}
        </Anchor>
      ))}
    </nav>
  );
}
