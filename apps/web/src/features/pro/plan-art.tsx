import type { ReactNode } from "react";
import { TopicArt } from "@/features/interview/topic-art";

// Hình của từng quyền lợi trên bảng "gói này mở gì": vẽ phẳng đúng thứ người học sẽ gặp (thẻ câu, lộ trình, code chạy, diff của PR, biểu đồ
// sự cố). Màu theo data-nb-book của ô. Ba hình dùng lại bộ hình chủ đề.
export type PlanArtId = "cards" | "route" | "sql" | "deep" | "mock" | "run" | "senior" | "diff" | "incident";

const DRAWN: Partial<Record<PlanArtId, ReactNode>> = {
  cards: (
    <>
      <rect x="60" y="12" width="128" height="84" className="nb-f-light" />
      <rect x="40" y="30" width="128" height="84" className="nb-f-pale" />
      <rect x="20" y="48" width="128" height="94" className="nb-f-cream" />
      <rect x="20" y="48" width="128" height="16" className="nb-f-deep" />
      <path d="M36 82h84M36 100h60" className="nb-s-deep nb-s-thin" />
      <path d="M36 122l8 8 14-16" className="nb-s-c" />
    </>
  ),
  route: (
    <>
      <path d="M24 122h52V82h52V42h44" className="nb-s-cream" />
      <rect x="10" y="108" width="30" height="30" className="nb-f-cream" />
      <rect x="62" y="68" width="30" height="30" className="nb-f-light" />
      <rect x="114" y="28" width="30" height="30" className="nb-f-pale" />
      <path d="M18 123l6 6 10-12" className="nb-s-deep nb-s-thin" />
      <path d="M170 60V10" className="nb-s-deep" />
      <path d="M170 10h24l-8 10 8 10h-24z" className="nb-f-light" />
    </>
  ),
  deep: (
    <>
      <rect x="30" y="8" width="140" height="134" className="nb-f-cream" />
      <rect x="30" y="8" width="140" height="20" className="nb-f-deep" />
      <path d="M46 46h92M46 62h64" className="nb-s-deep nb-s-thin" />
      <rect x="46" y="78" width="108" height="20" className="nb-f-light" />
      <rect x="58" y="98" width="84" height="16" className="nb-f-pale" />
      <rect x="70" y="114" width="60" height="16" className="nb-f-light" />
      <path d="M100 82v40M90 114l10 10 10-10" className="nb-s-c" />
    </>
  ),
  run: (
    <>
      <rect x="12" y="14" width="176" height="126" className="nb-f-deep" />
      <rect x="12" y="14" width="176" height="18" className="nb-f-light" />
      <path d="M28 52l12 10-12 10M50 72h34" className="nb-s-cream nb-s-thin" />
      <path d="M28 92h70M28 110h46" className="nb-s-light nb-s-thin" />
      <circle cx="150" cy="100" r="28" className="nb-f-cream" />
      <path d="M137 101l9 10 17-21" className="nb-s-c" />
    </>
  ),
  diff: (
    <>
      <rect x="12" y="10" width="176" height="132" className="nb-f-cream" />
      <path d="M28 30h70" className="nb-s-deep nb-s-thin" />
      <rect x="12" y="46" width="176" height="20" className="nb-f-light" />
      <path d="M24 56h8M44 56h88" className="nb-s-deep nb-s-thin" />
      <rect x="12" y="66" width="176" height="20" className="nb-f-pale" />
      <path d="M24 76h8M28 72v8M44 76h64" className="nb-s-deep nb-s-thin" />
      <path d="M28 104h54M28 122h36" className="nb-s-deep nb-s-thin" />
      <circle cx="136" cy="96" r="26" className="nb-f-light" />
      <circle cx="136" cy="96" r="26" className="nb-s-deep" />
      <path d="M155 116l24 24" className="nb-s-deep" />
    </>
  ),
  incident: (
    <>
      <rect x="12" y="24" width="176" height="100" className="nb-f-cream" />
      <path d="M12 58h176M12 90h176" className="nb-s-light nb-s-thin" />
      <path d="M24 106h40l14-12 16 8 18-64 18 58 14-10h32" className="nb-s-c" />
      <circle cx="112" cy="36" r="14" className="nb-f-deep" />
      <path d="M112 29v7M112 42v1" className="nb-s-cream nb-s-thin" />
      <rect x="84" y="124" width="32" height="18" className="nb-f-deep" />
    </>
  ),
};
const TOPIC = { sql: "database", mock: "talk", senior: "distributed" } as const;

export function PlanArt({ art, className }: { art: PlanArtId; className?: string }) {
  if (art in TOPIC) return <TopicArt art={TOPIC[art as keyof typeof TOPIC]} className={className} />;
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {DRAWN[art]}
    </svg>
  );
}
