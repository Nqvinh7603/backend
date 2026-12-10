import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./notebook.css";

// Bìa và icon của từng sổ tay: SVG vẽ tay ngay trong code (không ảnh, không bộ icon ngoài), cùng dáng trang sổ: giấy ngà, dải lò
// xo bên trái, nét mực navy. Màu lấy từ biến CSS (.nb-cover trong notebook.css) nên đổi theo nền tối; bản xuất ảnh luôn sáng.
// Mỗi cuốn một hình: java-core tách cà phê + hộp class, java-concurrency các luồng song song, database trụ dữ liệu + cây index,
// spring chiếc lá, system-design hộp và mũi tên, docker-devops chồng container, all (trọn bộ) chồng sách.
export type CoverId = "java-core" | "java-concurrency" | "database" | "spring" | "system-design" | "docker-devops" | "all";

// Nét và mảng tô là class (.nb-ink, .nb-soft, .nb-thin trong notebook.css): thuộc tính SVG không nhận var() ở mọi trình duyệt.

// Hình vẽ trong ô 120×120 (gốc toạ độ ở góc trên trái của vùng vẽ).
const MOTIFS: Record<CoverId, ReactNode> = {
  "java-core": (
    <>
      <rect x="62" y="14" width="40" height="34" className="nb-soft" />
      <path d="M62 26h40M62 36h40" className="nb-ink" />
      <path d="M24 58h52v26a18 18 0 0 1-18 18H42a18 18 0 0 1-18-18z" className="nb-soft" />
      <path d="M76 64h6a10 10 0 0 1 0 20h-8" className="nb-ink" />
      <path d="M16 108h76" className="nb-ink" />
      <path d="M38 50c-4-5 4-8 0-14M52 50c-4-5 4-8 0-14" className="nb-ink" />
    </>
  ),
  "java-concurrency": (
    <>
      <path d="M14 30c14-6 28 6 42 0s28-6 42 0" className="nb-ink" />
      <path d="M14 60c14-6 28 6 42 0s28-6 42 0" className="nb-ink" />
      <path d="M14 90c14-6 28 6 42 0s28-6 42 0" className="nb-ink" />
      <path d="M92 24l8 6-8 6M92 54l8 6-8 6M92 84l8 6-8 6" className="nb-ink" />
      <rect x="50" y="18" width="12" height="84" className="nb-soft" />
    </>
  ),
  database: (
    <>
      <path d="M14 30v52c0 7 13 12 28 12s28-5 28-12V30" className="nb-soft" />
      <ellipse cx="42" cy="30" rx="28" ry="10" className="nb-soft" />
      <path d="M14 48c0 7 13 12 28 12s28-5 28-12M14 66c0 7 13 12 28 12s28-5 28-12" className="nb-ink" />
      <circle cx="94" cy="40" r="7" className="nb-soft" />
      <circle cx="82" cy="72" r="6" className="nb-soft" />
      <circle cx="106" cy="72" r="6" className="nb-soft" />
      <path d="M90 46l-5 20M98 46l5 20M76 92h36" className="nb-ink" />
    </>
  ),
  spring: (
    <>
      <path d="M22 98C20 52 52 20 100 18c2 48-30 80-78 80z" className="nb-soft" />
      <path d="M22 98C46 74 66 54 92 28" className="nb-ink" />
      <path d="M44 76l-2-20M58 62l-1-20M72 48l-2-14M44 76l20 2M58 62l20 2M72 48l16 1" className="nb-ink" />
      <path d="M22 98l-8 10" className="nb-ink" />
    </>
  ),
  "system-design": (
    <>
      <rect x="40" y="10" width="40" height="26" className="nb-soft" />
      <rect x="8" y="80" width="40" height="26" className="nb-soft" />
      <rect x="72" y="80" width="40" height="26" className="nb-soft" />
      <path d="M60 36v18M60 54H28v22M60 54h32v22" className="nb-ink" />
      <path d="M23 70l5 7 5-7M87 70l5 7 5-7" className="nb-ink" />
      <path d="M48 93h24" className="nb-ink" strokeDasharray="4 5" />
    </>
  ),
  "docker-devops": (
    <>
      <rect x="16" y="62" width="28" height="24" className="nb-soft" />
      <rect x="46" y="62" width="28" height="24" className="nb-soft" />
      <rect x="76" y="62" width="28" height="24" className="nb-soft" />
      <rect x="31" y="36" width="28" height="24" className="nb-soft" />
      <rect x="61" y="36" width="28" height="24" className="nb-soft" />
      <rect x="46" y="10" width="28" height="24" className="nb-soft" />
      <path d="M25 66v16M35 66v16M55 66v16M65 66v16M85 66v16M95 66v16M40 40v16M50 40v16M70 40v16M80 40v16M55 14v16M65 14v16" className="nb-ink nb-thin" />
      <path d="M8 102c10-6 20 6 30 0s20-6 30 0 20 6 30 0 14-4 18-2" className="nb-ink" />
    </>
  ),
  all: (
    <>
      <rect x="18" y="80" width="86" height="20" className="nb-soft" />
      <rect x="24" y="58" width="78" height="20" className="nb-soft" />
      <rect x="14" y="36" width="82" height="20" className="nb-soft" />
      <rect x="30" y="14" width="70" height="20" className="nb-soft" />
      <path d="M30 80v20M36 58v20M26 36v20M42 14v20" className="nb-ink" />
      <path d="M56 90h36M50 68h40M40 46h44M54 24h36" className="nb-ink nb-thin" />
    </>
  ),
};

// Bìa đầy đủ (thẻ ở mục lục, đầu trang một cuốn): khung giấy 3:4 có dải lò xo, hình ở giữa.
export function NotebookCover({ id, className, title }: { id: CoverId; className?: string; title?: string }) {
  const holes = Array.from({ length: 9 }, (_, index) => 14 + index * 17);
  return (
    <svg viewBox="0 0 150 200" className={cn("nb-cover block", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <rect x="1" y="1" width="148" height="198" className="nb-cover-paper" />
      <path d="M26 1v198" className="nb-cover-margin" strokeDasharray="4 4" />
      {holes.map((y) => (
        <g key={y}>
          <circle cx="16" cy={y} r="3.5" className="nb-cover-hole" />
          <path d={`M2 ${y - 2}h12`} className="nb-cover-ring" />
        </g>
      ))}
      <path d="M40 168h96M40 178h66" className="nb-ink nb-thin" opacity="0.5" />
      <g transform="translate(30 30)">{MOTIFS[id]}</g>
    </svg>
  );
}

// Icon vuông (đầu trang sổ, bản xuất ảnh): chỉ hình, không lò xo.
export function NotebookIcon({ id, className }: { id: CoverId; className?: string }) {
  return (
    <svg viewBox="-4 -4 128 128" className={cn("nb-cover block", className)} aria-hidden>
      {MOTIFS[id]}
    </svg>
  );
}
