import type { ReactNode } from "react";
import type { CoverId } from "@/features/notebook/notebook-cover";
import { TechMark } from "@/features/interview/tech-logo";
import { cn } from "@/lib/utils";
import type { HubRowKey } from "./practice-hub-model";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";

// Màu và hình của bảy loại bài (23/12/2026): mỗi loại một bìa Sổ tay, không loại nào trùng. Ba loại dùng logo thật của công nghệ; bốn loại vẽ
// riêng, cùng khung 200×160 và cùng kiểu mảng phẳng.
export const KIND_COVER: Record<HubRowKey, CoverId> = { simulations: "system-design", sql: "database", java: "java-core", trace: "java-concurrency", aws: "docker-devops", review: "all", miniwallet: "spring", incident: "automation-testing" };

const OWN: Partial<Record<HubRowKey, ReactNode>> = {
  // Chạy từng dòng: tờ code có một dòng đang sáng, nối sang ba ô nhớ.
  trace: (
    <>
      <rect x="24" y="20" width="98" height="120" className="nb-f-cream" />
      <rect x="24" y="68" width="98" height="20" className="nb-f-light" />
      <rect x="24" y="68" width="6" height="20" className="nb-f-c" />
      <path d="M38 38h46M38 54h60M40 78h52M38 104h64M38 120h36" className="nb-s-light nb-s-thin" />
      <path d="M122 78h16" className="nb-s-light" />
      <rect x="138" y="30" width="40" height="28" className="nb-f-pale" />
      <rect x="138" y="64" width="40" height="28" className="nb-f-c" />
      <rect x="138" y="98" width="40" height="28" className="nb-f-pale" />
    </>
  ),
  aws: (
    <>
      <g className="pa-float">
        <path d="M58 92a28 28 0 0 1 2-56 40 40 0 0 1 74-8 30 30 0 0 1 20 64z" className="nb-f-cream" />
        <path d="M58 92a28 28 0 0 1-26-36c10 14 40 20 74 14s54-4 68-6a30 30 0 0 1-20 28z" className="nb-f-light" />
      </g>
      <path d="M60 100v18M106 100v18M152 100v18" className="nb-s-light nb-s-thin" strokeDasharray="4 5" />
      {[40, 86, 132].map((x, index) => (
        <g key={x}>
          <rect x={x} y="120" width="40" height="30" className={index === 1 ? "nb-f-cream" : "nb-f-pale"} />
          <path d={`M${x + 8} 130h16M${x + 8} 140h10`} className="nb-s-deep nb-s-thin" />
        </g>
      ))}
    </>
  ),
  review: (
    <>
      <rect x="22" y="12" width="120" height="138" className="nb-f-cream" />
      <rect x="22" y="12" width="120" height="18" className="nb-f-light" />
      <path d="M36 46h64M36 62h82" className="nb-s-c nb-s-thin" />
      <rect x="22" y="74" width="120" height="18" className="nb-f-pale" />
      <rect x="22" y="92" width="120" height="18" className="nb-f-light" />
      <path d="M36 83h52M36 101h70M36 124h48M36 138h70" className="nb-s-deep nb-s-thin" />
      <g className="pa-scan">
        <path d="M150 110l32 34" className="nb-s-deep" />
        <circle cx="128" cy="86" r="32" className="nb-f-deep" />
        <circle cx="128" cy="86" r="24" className="nb-f-pale" />
        <path d="M128 72v16M128 97v1" className="nb-s-c" />
      </g>
    </>
  ),
  miniwallet: (
    <>
      <g className="pa-slide">
        <rect x="42" y="18" width="112" height="72" className="nb-f-cream" />
        <rect x="42" y="32" width="112" height="14" className="nb-f-deep" />
        <path d="M54 62h34" className="nb-s-c nb-s-thin" />
      </g>
      <rect x="18" y="58" width="160" height="92" className="nb-f-light" />
      <rect x="18" y="58" width="160" height="16" className="nb-f-pale" />
      <rect x="126" y="92" width="62" height="32" className="nb-f-deep" />
      <circle cx="144" cy="108" r="8" className="nb-f-cream" />
      <path d="M32 92h54M32 108h36M32 132h70" className="nb-s-deep nb-s-thin" />
    </>
  ),
  incident: (
    <>
      <path d="M100 22V6M44 40L32 28M156 40l12-12M26 84H8M174 84h18" className="nb-s-light" />
      <path d="M56 118V78a44 44 0 0 1 88 0v40z" className="nb-f-cream" />
      <g className="pa-beam">
        <path d="M100 118V60a26 26 0 0 1 26 26v32z" className="nb-f-light" />
        <circle cx="100" cy="88" r="13" className="nb-f-c" />
      </g>
      <rect x="40" y="116" width="120" height="18" className="nb-f-pale" />
      <rect x="28" y="132" width="144" height="18" className="nb-f-deep" />
    </>
  ),
};
const SHARED = { simulations: "distributed", sql: "database", java: "java" } as const;

export function PracticeArt({ kind, className }: { kind: HubRowKey; className?: string }) {
  // Logo Kafka màu đen: nền tối thì đảo sang bản trắng, như bản trắng của chính hãng.
  if (kind in SHARED) return <TechMark art={SHARED[kind as keyof typeof SHARED]} className={cn(className, kind === "simulations" && "dark:invert-[.9]")} />;
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {OWN[kind]}
    </svg>
  );
}
