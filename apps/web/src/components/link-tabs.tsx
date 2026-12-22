import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import type { ComponentType } from "react";
import { SlideIndicator } from "@/components/ui/slide-indicator";
import { cn } from "@/lib/utils";

export type LinkTab = { href: string; label: string; isActive: boolean; isLocked?: boolean; count?: number | string; className?: string };

type LinkLike = ComponentType<React.ComponentProps<typeof Link>>;

// Thanh tab dạng link (mỗi tab là một trang, có URL riêng): chữ 14px (đậm 600 ở tab đang xem), gạch chân màu nhấn ở tab đang xem, kẻ tóc dưới.
// Gạch chân trượt sang tab mới (SlideIndicator); trước khi JS chạy, tab đang xem tự vẽ viền dưới.
// `linkAs`: component link thay cho next/link (vd. MemberLink để khách không prefetch trang cần đăng nhập).
// `count`: số nhỏ màu phụ sau nhãn (vd. số câu của chủ đề con ở trang nhóm Phỏng vấn). `scroll={false}` giữ vị trí cuộn khi các tab cùng một màn.
export function LinkTabs({ tabs, label, className, linkAs: Anchor = Link, scroll }: { tabs: LinkTab[]; label: string; className?: string; linkAs?: LinkLike; scroll?: boolean }) {
  return (
    <nav aria-label={label} className={cn("scrollbar-clean relative flex gap-6 overflow-x-auto border-b border-border max-sm:pr-10 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]", className)}>
      {tabs.map((tab) => (
        <Anchor
          key={tab.href}
          href={tab.href}
          scroll={scroll}
          aria-current={tab.isActive ? "page" : undefined}
          className={cn(
            "-mb-px flex h-11 shrink-0 items-center gap-1.5 border-b-2 text-ui font-medium whitespace-nowrap transition-colors",
            tab.isActive ? "border-primary font-semibold text-foreground in-data-indicator:border-transparent" : "border-transparent text-muted-foreground hover:text-foreground",
            tab.className,
          )}
        >
          {tab.label}
          {tab.count !== undefined && <span className="font-medium text-muted-foreground tabular-nums">{tab.count}</span>}
          {tab.isLocked && <LockKeyhole className="size-3.5" aria-hidden="true" />}
        </Anchor>
      ))}
      <SlideIndicator className="bg-primary" />
    </nav>
  );
}
