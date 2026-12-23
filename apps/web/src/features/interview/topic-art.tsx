import type { ReactNode } from "react";

// Hình của từng chủ đề (một nguồn cho mọi trang), vẽ phẳng cùng kiểu với bìa Sổ tay (kem + hai sắc nhạt của màu nhóm; class .nb-f-*, .nb-s-*).
// Khung 200×160, đáy hình nằm trên y = 150 để mọi phần đứng cùng một mặt đất.
export type TopicArtId = "java" | "oop" | "spring" | "qa" | "database" | "distributed" | "devops" | "ai" | "post" | "dsa" | "threads";

const rack = (x: number) => (
  <>
    <rect x={x} y="14" width="88" height="136" className="nb-f-cream" />
    {[26, 66, 106].map((y, index) => (
      <g key={y}>
        <rect x={x + 10} y={y} width="68" height="30" className={index === 1 ? "nb-f-light" : "nb-f-pale"} />
        <rect x={x + 18} y={y + 11} width="8" height="8" className="nb-f-c" />
        <path d={`M${x + 36} ${y + 15}h34`} className="nb-s-deep nb-s-thin" />
      </g>
    ))}
  </>
);

const ART: Record<TopicArtId, ReactNode> = {
  java: (
    <>
      {rack(92)}
      <path d="M40 74c-6-7 6-12 0-21M58 74c-6-7 6-12 0-21" className="nb-s-light nb-s-thin" />
      <path d="M82 96h6a13 13 0 0 1 0 26h-8" className="nb-s-cream" />
      <path d="M16 86h68v30a24 24 0 0 1-24 24H40a24 24 0 0 1-24-24z" className="nb-f-cream" />
      <rect x="16" y="100" width="68" height="10" className="nb-f-light" />
      <rect x="8" y="142" width="84" height="8" className="nb-f-deep" />
    </>
  ),
  spring: (
    <>
      {rack(18)}
      <path d="M100 138C96 92 128 58 190 52c4 54-32 92-90 86z" className="nb-f-light" />
      <path d="M94 150c22-28 46-50 78-80" className="nb-s-deep" />
      <path d="M124 120l-3-22M142 102l-2-22M124 120l24 1M142 102l24 0" className="nb-s-deep nb-s-thin" />
    </>
  ),
  database: (
    <>
      <path d="M96 46v88c0 9 19 16 44 16s44-7 44-16V46z" className="nb-f-light" />
      <ellipse cx="140" cy="46" rx="44" ry="15" className="nb-f-pale" />
      <path d="M96 76c0 9 19 16 44 16s44-7 44-16M96 106c0 9 19 16 44 16s44-7 44-16" className="nb-s-deep nb-s-thin" />
      <path d="M14 74v62c0 8 17 14 40 14s40-6 40-14V74z" className="nb-f-cream" />
      <ellipse cx="54" cy="74" rx="40" ry="14" className="nb-f-light" />
      <path d="M14 104c0 8 17 14 40 14s40-6 40-14" className="nb-s-c nb-s-thin" />
    </>
  ),
  distributed: (
    <>
      <rect x="6" y="122" width="188" height="12" className="nb-f-deep" />
      {[26, 74, 122, 170].map((x) => (
        <circle key={x} cx={x} cy="138" r="11" className="nb-f-pale" />
      ))}
      {[12, 60, 108].map((x, index) => (
        <g key={x}>
          <rect x={x} y="84" width="40" height="38" className={index === 1 ? "nb-f-light" : "nb-f-cream"} />
          <path d={`M${x} 84l20 18 20-18`} className="nb-s-c nb-s-thin" />
        </g>
      ))}
      <rect x="128" y="16" width="60" height="52" className="nb-f-cream" />
      <path d="M140 8v8M158 8v8M176 8v8M140 68v8M158 68v8M176 68v8" className="nb-s-light nb-s-thin" />
      <path d="M162 22l-18 24h12l-4 18 20-26h-13z" className="nb-f-c" />
    </>
  ),
  devops: (
    <>
      <rect x="6" y="112" width="56" height="38" className="nb-f-cream" />
      <rect x="66" y="112" width="56" height="38" className="nb-f-light" />
      <rect x="36" y="70" width="56" height="38" className="nb-f-pale" />
      <path d="M20 120v22M34 120v22M48 120v22M80 120v22M94 120v22M108 120v22M50 78v22M64 78v22M78 78v22" className="nb-s-c nb-s-thin" />
      <path d="M154 28l38 14v38c0 34-20 56-38 66-18-10-38-32-38-66V42z" className="nb-f-cream" />
      <path d="M154 44l24 9v28c0 22-12 38-24 46z" className="nb-f-light" />
      <path d="M136 84l13 14 24-30" className="nb-s-deep" />
      <path d="M64 58V20M64 20h28M92 20v14" className="nb-s-light" />
    </>
  ),
  qa: (
    <>
      <rect x="14" y="22" width="136" height="110" className="nb-f-cream" />
      <rect x="14" y="22" width="136" height="20" className="nb-f-light" />
      {[56, 82, 108].map((y) => (
        <g key={y}>
          <rect x="28" y={y} width="18" height="18" className="nb-f-pale" />
          <path d={`M32 ${y + 9}l4 5 7-10`} className="nb-s-deep nb-s-thin" />
          <path d={`M58 ${y + 9}h${y === 82 ? 48 : 68}`} className="nb-s-c nb-s-thin" />
        </g>
      ))}
      <path d="M124 76v72l17-17 13 27 14-7-13-26 24-2z" className="nb-f-light" />
      <path d="M124 76v72l17-17 13 27 14-7-13-26 24-2z" className="nb-s-deep nb-s-thin" />
    </>
  ),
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
  ai: (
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
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {ART[art]}
    </svg>
  );
}

// Hình của tám nhóm chủ đề.
const GROUP_ARTS: Record<string, TopicArtId> = { java: "java", oop: "oop", spring: "spring", qa: "qa", database: "database", distributed: "distributed", "devops-security": "devops", "ai-soft-skills": "ai" };
export const artOfGroup = (groupId: string): TopicArtId => GROUP_ARTS[groupId] ?? "post";
