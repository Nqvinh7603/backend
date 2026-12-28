import type { ReactNode } from "react";
import { isTechArt, TechLogo, type TechArtId } from "./tech-logo";

// Hình của từng chủ đề (một nguồn cho mọi trang). Chủ đề gắn với công nghệ dùng logo thật (tech-logo.tsx); phần còn lại vẽ phẳng cùng kiểu với bìa Sổ tay (kem + hai sắc nhạt của màu nhóm; class .nb-f-*, .nb-s-*).
// Khung 200×160, đáy hình nằm trên y = 150 để mọi phần đứng cùng một mặt đất.
type DrawnArtId = "oop" | "talk" | "post" | "dsa" | "threads";
export type TopicArtId = DrawnArtId | Extract<TechArtId, "java" | "spring" | "qa" | "database" | "distributed" | "devops" | "ai" | "monitor" | "memory" | "kubernetes" | "git">;

const ART: Record<DrawnArtId, ReactNode> = {
  oop: (
    <>
      <path d="M100 58v26M44 104V84h112v20" className="nb-s-cream" />
      <rect x="58" y="10" width="84" height="52" className="nb-f-cream" />
      <rect x="58" y="10" width="84" height="15" className="nb-f-light" />
      <path d="M68 38h50M68 50h34" className="nb-s-c nb-s-thin" />
      <rect x="8" y="102" width="74" height="48" className="nb-f-light" />
      <rect x="8" y="102" width="74" height="14" className="nb-f-deep" />
      <path d="M18 128h42M18 139h28" className="nb-s-deep nb-s-thin" />
      <rect x="118" y="102" width="74" height="48" className="nb-f-pale" />
      <rect x="118" y="102" width="74" height="14" className="nb-f-deep" />
      <path d="M128 128h42M128 139h28" className="nb-s-deep nb-s-thin" />
    </>
  ),
  talk: (
    <>
      <path d="M88 10h100v62h-54l-20 20V72H88z" className="nb-f-cream" />
      <path d="M104 30h68M104 44h50M104 58h34" className="nb-s-c nb-s-thin" />
      <circle cx="46" cy="66" r="22" className="nb-f-cream" />
      <path d="M8 150v-18a38 38 0 0 1 76 0v18z" className="nb-f-light" />
      <circle cx="136" cy="112" r="16" className="nb-f-pale" />
      <path d="M106 150v-2a30 20 0 0 1 60 0v2z" className="nb-f-light" />
    </>
  ),
  dsa: (
    <>
      <path d="M100 44v14M100 58H50v20M100 58h50v20M50 104v12M50 116H26v10M50 116h24v10" className="nb-s-cream" />
      <rect x="78" y="10" width="44" height="36" className="nb-f-cream" />
      <rect x="28" y="70" width="44" height="36" className="nb-f-light" />
      <rect x="128" y="70" width="44" height="36" className="nb-f-pale" />
      <rect x="8" y="120" width="36" height="30" className="nb-f-cream" />
      <rect x="56" y="120" width="36" height="30" className="nb-f-cream" />
      <path d="M92 28h16M42 88h16M142 88h16M18 135h16M66 135h16" className="nb-s-deep nb-s-thin" />
      <rect x="116" y="126" width="24" height="24" className="nb-f-light" />
      <rect x="142" y="126" width="24" height="24" className="nb-f-pale" />
      <rect x="168" y="126" width="24" height="24" className="nb-f-light" />
    </>
  ),
  threads: (
    <>
      <path d="M8 40h74M8 82h74M8 124h74" className="nb-s-light" />
      <path d="M118 40h64M118 82h64M118 124h64" className="nb-s-cream" />
      <path d="M172 30l12 10-12 10M172 72l12 10-12 10M172 114l12 10-12 10" className="nb-s-cream" />
      <rect x="20" y="28" width="26" height="24" className="nb-f-cream" />
      <rect x="44" y="70" width="26" height="24" className="nb-f-cream" />
      <rect x="14" y="112" width="26" height="24" className="nb-f-cream" />
      <path d="M86 58V44a16 16 0 0 1 32 0v14" className="nb-s-light" />
      <rect x="72" y="58" width="60" height="58" className="nb-f-deep" />
      <rect x="80" y="66" width="44" height="42" className="nb-f-light" />
      <circle cx="102" cy="82" r="6" className="nb-f-deep" />
      <path d="M102 86v10" className="nb-s-deep" />
      <rect x="8" y="142" width="184" height="8" className="nb-f-deep" />
    </>
  ),
  post: (
    <>
      <path d="M100 44C78 26 42 24 10 32v110c32-8 68-6 90 8z" className="nb-f-cream" />
      <path d="M100 44c22-18 58-20 90-12v110c-32-8-68-6-90 8z" className="nb-f-pale" />
      <path d="M26 58c20-4 40-2 58 6M26 80c20-4 40-2 58 6M26 102c20-4 40-2 58 6M116 64c18-8 38-10 58-6M116 86c18-8 38-10 58-6" className="nb-s-c nb-s-thin" />
      <path d="M150 26v44l12-10 12 10V28z" className="nb-f-deep" />
    </>
  ),
};

export function TopicArt({ art, className }: { art: TopicArtId; className?: string }) {
  if (isTechArt(art)) return <TechLogo art={art} className={className} />;
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {ART[art]}
    </svg>
  );
}

// Hình của tám nhóm chủ đề.
const GROUP_ARTS: Record<string, TopicArtId> = { java: "java", oop: "oop", spring: "spring", qa: "qa", database: "database", distributed: "distributed", "devops-security": "devops", "ai-soft-skills": "ai" };
export const artOfGroup = (groupId: string): TopicArtId => GROUP_ARTS[groupId] ?? "post";
