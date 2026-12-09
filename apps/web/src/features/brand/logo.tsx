import { cn } from "@/lib/utils";

// Logo SteelReed "Reed Bars" (chủ dự án chốt 09/12/2026): ba thanh thép cao dần Junior → Middle → Senior, đầu mỗi thanh
// vát dốc như ngòi bút sậy (mũi nhọn bên trái, các đỉnh thành răng cưa nên không lẫn với cột sóng điện thoại), thanh cao
// nhất có khe ngòi. Lưới 24, vẽ trong 3.5–20.5, thanh rộng 4.5 (rõ ở 16px). Màu theo currentColor.
// Cùng path với favicon/icon (scripts/build-brand-assets.mjs), bìa bài (build-post-covers.mjs), ảnh chia sẻ (card-image.tsx).
export const LOGO_PATHS = [
  "M3.5 20.5H8V17L3.5 11.5Z",
  "M9.75 20.5H14.25V13.5L9.75 8Z",
  "M16 20.5H20.5V9L18.85 6.98V13H17.65V5.52L16 3.5Z",
] as const;

// Chữ của lockup: chữ thường, Inter 700, khít -0.035em. Chỉ đi cạnh ô logo; trong câu chữ tên vẫn là "SteelReed".
export const WORDMARK = "steelreed";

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
      <LogoMark className={size === "md" ? "size-7" : "size-6"} />
    </span>
  );
}

// Tên trong lockup. Link bọc ngoài mang aria-label / title "SteelReed" cho trình đọc màn hình.
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("font-bold tracking-[-0.035em]", className)}>{WORDMARK}</span>;
}
