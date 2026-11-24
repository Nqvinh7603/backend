import { ArrowRight } from "lucide-react";
import { MemberLink as Link } from "@/features/access/member-link";

// Đầu một khối: tiêu đề + một câu, link chữ bên phải. Không vạch màu, không khung.
export function SectionHeader({ title, body, href, linkLabel }: { title: string; body?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{title}</h2>
        {body && <p className="mt-1 text-[15px] leading-6 text-muted-foreground">{body}</p>}
      </div>
      {href && linkLabel && (
        <Link href={href} className="inline-flex h-9 shrink-0 items-center gap-1.5 text-[15px] font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline">
          {linkLabel}
          <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}
