import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

// Dải navy đầu trang hub (14/12/2026, theo trang Bài tập mà chủ dự án khen): tên trang, một câu dẫn, vài con số thật, một nút
// chính, và bên phải một khung "nội dung thật" (code, câu hỏi, gói…) trên nền --band-panel. Token chữ / kẻ / nút được đặt lại
// trong .hub-band (globals.css) nên component bên trong tự theo nền tối ở cả hai chế độ. Dải tự là container (@container):
// bố cục theo bề ngang của chính dải, không theo màn hình. Không vạch màu ở mép trên, không gradient màu, không phát sáng.

export function HubBand({ labelledBy, panel, children, className }: { labelledBy: string; panel?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={labelledBy} className={cn("hub-band @container relative overflow-hidden", className)}>
      <div className={cn("relative grid gap-6 p-5 @min-[40rem]:p-8 @min-[64rem]:gap-10", panel && "@min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]")}>
        <div className="flex min-w-0 flex-col">{children}</div>
        {panel}
      </div>
    </section>
  );
}

export function BandTitle({ id, title, lead }: { id: string; title: string; lead?: string }) {
  return (
    <>
      <h1 id={id} className="text-title-sm text-balance text-foreground sm:text-title">
        {title}
      </h1>
      {lead && <p className="mt-2 max-w-prose text-lead text-muted-foreground">{lead}</p>}
    </>
  );
}

// Hàng số: mỗi ô cao cố định (số về sau không đổi cỡ ô), nhãn dưới số.
export function BandStats({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("mt-6 grid grid-cols-3 border-y border-border", className)}>{children}</dl>;
}

export function BandStat({ label, ariaLabel, children }: { label: string; ariaLabel?: string; children: ReactNode }) {
  return (
    <div className="flex h-[4.5rem] min-w-0 flex-col justify-center gap-0.5 border-border not-first:border-l not-first:pl-3 @min-[40rem]:not-first:pl-5">
      <dt className="order-last truncate text-meta text-muted-foreground">{label}</dt>
      <dd className="truncate text-subhead font-bold text-foreground tabular-nums @min-[30rem]:text-stat" aria-label={ariaLabel}>
        {children}
      </dd>
    </div>
  );
}

// Khung nội dung thật bên phải dải: thanh trên có một "tab" tên (mono khi là tên tệp) và nhãn phụ bên phải, thân tuỳ trang, chân tuỳ chọn.
export function BandPanel({ tab, isMono, label, footer, children, className }: { tab: string; isMono?: boolean; label?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <figure aria-label={tab} className={cn("flex min-w-0 flex-col self-stretch border border-border bg-(--band-panel)", className)}>
      <figcaption className="flex h-10 items-stretch justify-between gap-3 border-b border-border pr-4 text-meta text-muted-foreground">
        <span className={cn("flex min-w-0 items-center border-r border-border bg-white/[0.06] px-4 font-medium text-foreground", isMono && "font-mono font-normal")}>
          <span className="truncate">{tab}</span>
        </span>
        {label && <span className="flex min-w-0 items-center truncate">{label}</span>}
      </figcaption>
      <div className="min-w-0 flex-1">{children}</div>
      {footer && <div className="flex min-h-10 items-center border-t border-border px-4 text-meta text-muted-foreground">{footer}</div>}
    </figure>
  );
}

// Một dòng trong khung: chấm / icon bên trái, chữ (một dòng), thông tin phụ bên phải. Có href thì cả dòng bấm được.
export function BandRow({ href, lead, meta, children }: { href?: string; lead?: ReactNode; meta?: ReactNode; children: ReactNode }) {
  const body = (
    <>
      {lead && <span className="flex w-4 shrink-0 justify-center text-muted-foreground">{lead}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {meta && <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{meta}</span>}
    </>
  );
  const row = "flex h-10 items-center gap-3 px-4 text-desc text-foreground/90";
  return (
    <li className="border-b border-border last:border-b-0">
      {href ? (
        <Link href={href} prefetch={false} className={cn(row, "outline-none transition-colors hover:bg-white/[0.05] hover:text-foreground focus-visible:inset-ring-2 focus-visible:inset-ring-ring")}>
          {body}
        </Link>
      ) : (
        <span className={row}>{body}</span>
      )}
    </li>
  );
}

export function BandPulse({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span className={cn("inline-block animate-pulse bg-muted align-middle motion-reduce:animate-none", className)} style={style} aria-hidden="true" />;
}
