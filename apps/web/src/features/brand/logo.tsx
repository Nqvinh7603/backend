import { cn } from "@/lib/utils";

// Logo: chữ B ghép từ hai khối server, mỗi khối một đèn trạng thái. Màu theo currentColor.
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={cn("size-5", className)} viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
        <path d="M6 4.5h8a2.6 2.6 0 0 1 2.6 2.6v1.8a2.6 2.6 0 0 1-2.6 2.6H6z" />
        <path d="M6 12.5h9.5a2.6 2.6 0 0 1 2.6 2.6v1.8a2.6 2.6 0 0 1-2.6 2.6H6z" />
      </g>
      <g fill="currentColor">
        <circle cx="12.6" cy="8" r="1.25" />
        <circle cx="14.1" cy="16" r="1.25" />
      </g>
    </svg>
  );
}

export function BrandBadge({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={cn("brand-mark flex shrink-0 items-center justify-center text-white", size === "md" ? "size-9 rounded-xl" : "size-8 rounded-lg")}>
      <LogoMark className={size === "md" ? "size-6" : "size-5"} />
    </span>
  );
}
