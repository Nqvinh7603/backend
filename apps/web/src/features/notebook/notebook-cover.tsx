import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./notebook.css";

// Bìa và icon của từng sổ tay: SVG vẽ ngay trong code (không ảnh, không bộ icon ngoài). Mỗi cuốn một màu riêng tràn hết bìa,
// gáy đậm hơn; hình phẳng nhiều mảng (kem + hai sắc nhạt của màu cuốn). Màu là token data-nb-book trong notebook.css (một chỗ,
// có bản nền tối). Hình: java-core tách cà phê + hộp class, java-concurrency các luồng qua một điểm đồng bộ, database trụ dữ
// liệu + cây index, spring chiếc lá, system-design hộp và mũi tên, docker-devops chồng container, automation-testing con trỏ bấm vào ô tích,
// all (trọn bộ) chồng bảy cuốn.
export type CoverId = "java-core" | "java-concurrency" | "database" | "spring" | "system-design" | "docker-devops" | "automation-testing" | "all";

const BOOK_IDS = ["java-core", "java-concurrency", "database", "spring", "system-design", "docker-devops", "automation-testing"] as const;

// Hình vẽ trong ô 120×120 (gốc toạ độ ở góc trên trái của vùng vẽ). Mảng tô / nét là class (.nb-f-*, .nb-s-* trong notebook.css).
const MOTIFS: Record<CoverId, ReactNode> = {
  "java-core": (
    <>
      <rect x="62" y="8" width="44" height="40" className="nb-f-light" />
      <rect x="62" y="8" width="44" height="12" className="nb-f-deep" />
      <path d="M70 30h28M70 39h20" className="nb-s-deep nb-s-thin" />
      <path d="M34 46c-5-6 5-10 0-17M48 46c-5-6 5-10 0-17" className="nb-s-light nb-s-thin" />
      <path d="M78 62h5a12 12 0 0 1 0 24h-7" className="nb-s-cream" />
      <path d="M20 54h58v28a22 22 0 0 1-22 22H42a22 22 0 0 1-22-22z" className="nb-f-cream" />
      <rect x="20" y="66" width="58" height="9" className="nb-f-light" />
      <rect x="10" y="106" width="78" height="8" rx="4" className="nb-f-deep" />
    </>
  ),
  "java-concurrency": (
    <>
      <path d="M8 28c14-8 28 8 42 0s28-8 42 0" className="nb-s-cream" />
      <path d="M8 60c14-8 28 8 42 0s28-8 42 0" className="nb-s-light" />
      <path d="M8 92c14-8 28 8 42 0s28-8 42 0" className="nb-s-cream" />
      <path d="M100 20l10 8-10 8M100 84l10 8-10 8" className="nb-s-cream" />
      <path d="M100 52l10 8-10 8" className="nb-s-light" />
      <rect x="49" y="10" width="18" height="100" rx="3" className="nb-f-deep" />
      <rect x="54" y="18" width="8" height="84" className="nb-f-pale" />
    </>
  ),
  database: (
    <>
      <path d="M8 26v58c0 8 14 14 32 14s32-6 32-14V26z" className="nb-f-cream" />
      <path d="M8 46c0 8 14 14 32 14s32-6 32-14M8 66c0 8 14 14 32 14s32-6 32-14" className="nb-s-c nb-s-thin" />
      <ellipse cx="40" cy="26" rx="32" ry="12" className="nb-f-light" />
      <path d="M93 42l-11 28M97 42l11 28" className="nb-s-cream nb-s-thin" />
      <circle cx="95" cy="36" r="10" className="nb-f-light" />
      <circle cx="80" cy="76" r="9" className="nb-f-cream" />
      <circle cx="110" cy="76" r="9" className="nb-f-pale" />
      <rect x="70" y="98" width="50" height="7" rx="3.5" className="nb-f-deep" />
    </>
  ),
  spring: (
    <>
      <path d="M14 104C2 90 2 66 16 52c12 16 12 36-2 52z" className="nb-f-light" />
      <path d="M22 100C20 52 54 16 108 12c2 52-32 88-86 88z" className="nb-f-cream" />
      <path d="M22 100C46 76 68 54 98 24" className="nb-s-c nb-s-thin" />
      <path d="M46 76l-2-20M62 60l-1-20M78 44l-2-14M46 76l20 2M62 60l20 2M78 44l16 1" className="nb-s-light nb-s-thin" />
      <path d="M22 100l-10 12" className="nb-s-deep" />
    </>
  ),
  "system-design": (
    <>
      <path d="M60 40v16M60 56H28v18M60 56h32v18" className="nb-s-cream" />
      <path d="M21 68l7 8 7-8M85 68l7 8 7-8" className="nb-s-cream" />
      <rect x="36" y="8" width="48" height="32" className="nb-f-cream" />
      <rect x="44" y="18" width="32" height="6" className="nb-f-light" />
      <rect x="4" y="80" width="46" height="30" className="nb-f-light" />
      <rect x="70" y="80" width="46" height="30" className="nb-f-pale" />
      <path d="M52 95h16" className="nb-s-deep nb-s-thin" strokeDasharray="3 5" />
    </>
  ),
  "docker-devops": (
    <>
      <rect x="10" y="58" width="32" height="28" className="nb-f-cream" />
      <rect x="44" y="58" width="32" height="28" className="nb-f-light" />
      <rect x="78" y="58" width="32" height="28" className="nb-f-cream" />
      <rect x="27" y="28" width="32" height="28" className="nb-f-light" />
      <rect x="61" y="28" width="32" height="28" className="nb-f-pale" />
      <rect x="44" y="0" width="32" height="26" className="nb-f-cream" />
      <path
        d="M21 64v16M31 64v16M55 64v16M65 64v16M89 64v16M99 64v16M38 34v16M48 34v16M72 34v16M82 34v16M55 6v14M65 6v14"
        className="nb-s-c nb-s-thin"
      />
      <path d="M2 104c10-7 20 7 30 0s20-7 30 0 20 7 30 0 16-5 26-2" className="nb-s-light" />
    </>
  ),
  "automation-testing": (
    <>
      <rect x="8" y="8" width="84" height="64" className="nb-f-cream" />
      <rect x="8" y="8" width="84" height="12" className="nb-f-light" />
      <rect x="18" y="30" width="14" height="14" className="nb-f-pale" />
      <path d="M21 37l4 4 6-8" className="nb-s-deep nb-s-thin" />
      <path d="M40 37h40" className="nb-s-c nb-s-thin" />
      <rect x="18" y="52" width="14" height="14" className="nb-f-pale" />
      <path d="M21 59l4 4 6-8" className="nb-s-deep nb-s-thin" />
      <path d="M40 59h30" className="nb-s-c nb-s-thin" />
      <path d="M70 62l0 46 11-11 9 19 8-4-9-18 15-1z" className="nb-f-light" />
      <path d="M70 62l0 46 11-11 9 19 8-4-9-18 15-1z" className="nb-s-deep nb-s-thin" />
    </>
  ),
  // Trọn bộ: chồng bảy cuốn, mỗi cuốn đúng màu của nó (token theo data-nb-book của từng nhóm).
  all: (
    <>
      {BOOK_IDS.map((id, index) => {
        const y = 4 + index * 16;
        const x = [14, 6, 18, 10, 4, 16, 8][index];
        const width = [92, 100, 86, 96, 104, 90, 98][index];
        return (
          <g key={id} data-nb-book={id}>
            <rect x={x} y={y} width={width} height="14" className="nb-f-light" />
            <rect x={x} y={y} width="10" height="14" className="nb-f-deep" />
            <rect x={x + width - 22} y={y + 5} width="14" height="5" className="nb-f-cream" />
          </g>
        );
      })}
    </>
  ),
};

// Bìa đầy đủ (thẻ ở mục lục, đầu trang một cuốn): bìa 3:4 màu cuốn tràn hết, gáy đậm bên trái, hình ở giữa, nhãn kem phía dưới.
export function NotebookCover({ id, className, title }: { id: CoverId; className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 150 200"
      data-nb-book={id}
      className={cn("nb-cover block", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect width="150" height="200" className="nb-bg" />
      <rect width="18" height="200" className="nb-spine" />
      <path d="M0 22h18M0 178h18" className="nb-s-light nb-s-thin" />
      <rect x="40" y="158" width="88" height="24" className="nb-f-cream" />
      <rect x="48" y="166" width="44" height="8" className="nb-f-c" />
      <g transform="translate(24 28)">{MOTIFS[id]}</g>
    </svg>
  );
}

// Icon vuông (dải đầu trang sổ, bản xuất ảnh): chỉ hình, nằm trên nền màu của dải.
export function NotebookIcon({ id, className }: { id: CoverId; className?: string }) {
  return (
    <svg viewBox="-4 -4 128 128" data-nb-book={id} className={cn("nb-cover block", className)} aria-hidden>
      {MOTIFS[id]}
    </svg>
  );
}
