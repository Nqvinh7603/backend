import { cn } from "@/lib/utils";

// Logo SteelReed ("Channel S"): hai thanh thép uốn ghép thành chữ S vuông, khe cắt ở thanh giữa là mối hàn.
// Lưới 24, vẽ trong 4–20, không nét nào mảnh hơn 2 đơn vị để còn rõ ở 16px. Màu theo currentColor.
// Cùng path với favicon/icon (scripts/build-brand-assets.mjs), bìa bài (build-post-covers.mjs) và logo email.
export const LOGO_PATHS = ["M4 4h13v3.5H7.5v2.75H11v3.5H4z", "M13 10.25h7V20H7v-3.5h9.5v-2.75H13z"] as const;

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg className={cn("size-5", className)} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {LOGO_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function BrandBadge({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={cn("brand-mark flex shrink-0 items-center justify-center text-white", size === "md" ? "size-8" : "size-7")}>
      <LogoMark className={size === "md" ? "size-[22px]" : "size-5"} />
    </span>
  );
}
