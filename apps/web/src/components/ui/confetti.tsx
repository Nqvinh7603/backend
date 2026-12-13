import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

// Giấy hoa cho khoảnh khắc thắng (đấu nhanh): 16 ô vuông màu thương hiệu (navy, hổ phách), toả từ giữa mép trên rồi tắt
// sau một giây, đúng một lần (component chỉ gắn một lần). Nằm tuyệt đối trong khung cha (cha cần relative + overflow-hidden),
// không bắt chuột, không đẩy bố cục. Giảm chuyển động: không vẽ (globals.css). Vị trí tính sẵn theo chỉ số, không ngẫu nhiên.
const COLORS = ["bg-primary", "bg-brand-accent", "bg-cta", "bg-primary/60"];
const PIECES = Array.from({ length: 16 }, (_, index) => {
  const angle = ((index / 15) * 160 - 80) * (Math.PI / 180);
  const reach = 90 + ((index * 37) % 70);
  return {
    color: COLORS[index % COLORS.length],
    size: index % 3 === 0 ? 8 : 6,
    x: Math.round(Math.sin(angle) * reach * 1.8),
    y: Math.round(Math.cos(angle) * reach * 0.9 + 30),
    rotate: ((index * 73) % 360) - 180,
    delay: (index % 4) * 30,
  };
});

export function Confetti({ className }: { className?: string }) {
  return (
    <span className={cn("pointer-events-none absolute inset-x-0 top-0 h-0", className)} aria-hidden="true">
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className={cn("confetti-piece absolute top-0 left-1/2 opacity-0", piece.color)}
          style={{ width: piece.size, height: piece.size, animationDelay: `${piece.delay}ms`, "--cx": `${piece.x}px`, "--cy": `${piece.y}px`, "--cr": `${piece.rotate}deg` } as CSSProperties}
        />
      ))}
    </span>
  );
}
