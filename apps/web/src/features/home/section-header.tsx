import { ArrowRight } from "lucide-react";
import Link from "next/link";

// Đầu một khối: vạch màu nhấn + tiêu đề + mô tả, link "Xem tất cả" bên phải.
export function SectionHeader({ title, body, href, linkLabel }: { title: string; body?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div>
        <h2 className="flex items-center gap-3 text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">
          <span className="h-6 w-1.5 rounded-full bg-primary" aria-hidden="true" />
          {title}
        </h2>
        {body && <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>}
      </div>
      {href && linkLabel && (
        <Link href={href} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-primary/30 px-4 text-sm font-medium text-primary transition-colors hover:bg-primary-light">
          {linkLabel}
          <ArrowRight className="size-4" />
        </Link>
      )}
    </div>
  );
}
