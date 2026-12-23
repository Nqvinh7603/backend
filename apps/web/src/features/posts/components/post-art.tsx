import type { ReactNode } from "react";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";

// Hình riêng cho bài viết, thêm vào bộ hình chủ đề (TopicArt): cùng khung 200×160, cùng nét, đứng trên thanh nền đậm ở y = 142.
export type PostArtId = "api" | "shield" | "clock" | "git" | "monitor" | "network" | "memory" | "cloud" | "money" | "chat" | "queue";

const ground = <rect x="8" y="142" width="184" height="8" className="nb-f-deep" />;

const ART: Record<PostArtId, ReactNode> = {
  api: (
    <>
      <rect x="12" y="40" width="64" height="102" className="nb-f-cream" />
      <rect x="12" y="40" width="64" height="18" className="nb-f-light" />
      <path d="M24 76h38M24 92h26M24 108h34" className="nb-s-c nb-s-thin" />
      <rect x="130" y="24" width="58" height="118" className="nb-f-pale" />
      <rect x="138" y="36" width="42" height="24" className="nb-f-light" />
      <rect x="138" y="68" width="42" height="24" className="nb-f-cream" />
      <rect x="138" y="100" width="42" height="24" className="nb-f-light" />
      <path d="M82 72h40M112 62l10 10-10 10M122 110H84M94 100l-10 10 10 10" className="nb-s-cream" />
    </>
  ),
  shield: (
    <>
      <path d="M100 10l62 22v46c0 34-32 56-62 64-30-8-62-30-62-64V32z" className="nb-f-cream" />
      <path d="M100 10l62 22v46c0 34-32 56-62 64z" className="nb-f-light" />
      <path d="M84 72V58a16 16 0 0 1 32 0v14" className="nb-s-deep" />
      <rect x="74" y="70" width="52" height="42" className="nb-f-deep" />
      <circle cx="100" cy="86" r="6" className="nb-f-pale" />
      <path d="M100 90v10" className="nb-s-light" />
    </>
  ),
  clock: (
    <>
      <rect x="14" y="44" width="92" height="98" className="nb-f-pale" />
      <rect x="14" y="44" width="92" height="22" className="nb-f-light" />
      <path d="M34 34v20M84 34v20" className="nb-s-cream" />
      {[28, 52].map((x) => [78, 100].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="14" height="14" className="nb-f-c" />))}
      <circle cx="136" cy="88" r="52" className="nb-f-cream" />
      <circle cx="136" cy="88" r="52" className="nb-s-deep nb-s-thin" />
      <path d="M136 56v34l24 14" className="nb-s-c" />
      <circle cx="136" cy="90" r="5" className="nb-f-deep" />
    </>
  ),
  git: (
    <>
      <path d="M22 116h152M58 116c22 0 14-62 44-62h72" className="nb-s-light" />
      <path d="M118 54c22 0 14 62 40 62" className="nb-s-cream" />
      <circle cx="30" cy="116" r="15" className="nb-f-cream" />
      <circle cx="84" cy="116" r="15" className="nb-f-cream" />
      <circle cx="162" cy="116" r="15" className="nb-f-cream" />
      <circle cx="108" cy="54" r="15" className="nb-f-pale" />
      <circle cx="166" cy="54" r="15" className="nb-f-pale" />
      <path d="M155 116l5 6 9-12" className="nb-s-deep nb-s-thin" />
      <path d="M126 20h54M126 32h34" className="nb-s-light nb-s-thin" />
    </>
  ),
  monitor: (
    <>
      <rect x="16" y="18" width="168" height="100" className="nb-f-cream" />
      <rect x="16" y="18" width="168" height="16" className="nb-f-light" />
      <path d="M28 88h26l12-30 18 44 16-34 10 20h22" className="nb-s-c" />
      <rect x="146" y="78" width="10" height="28" className="nb-f-light" />
      <rect x="160" y="58" width="10" height="48" className="nb-f-deep" />
      <rect x="88" y="118" width="24" height="24" className="nb-f-pale" />
    </>
  ),
  network: (
    <>
      <path d="M40 40l60 20 60-34M40 40l22 72 38-52 44 50 16-84M62 112h82" className="nb-s-light nb-s-thin" />
      <circle cx="40" cy="40" r="16" className="nb-f-cream" />
      <circle cx="160" cy="26" r="14" className="nb-f-pale" />
      <circle cx="100" cy="60" r="24" className="nb-f-cream" />
      <circle cx="62" cy="112" r="16" className="nb-f-pale" />
      <circle cx="144" cy="110" r="18" className="nb-f-cream" />
      <path d="M90 60h20M100 50v20" className="nb-s-c" />
    </>
  ),
  memory: (
    <>
      <path d="M60 16v14M84 16v14M108 16v14M132 16v14" className="nb-s-light" />
      <rect x="40" y="28" width="112" height="62" className="nb-f-cream" />
      <rect x="54" y="40" width="38" height="38" className="nb-f-light" />
      <rect x="100" y="40" width="38" height="16" className="nb-f-pale" />
      <rect x="100" y="62" width="38" height="16" className="nb-f-c" />
      {[16, 60, 104, 148].map((x, index) => (
        <rect key={x} x={x} y="104" width="38" height="38" className={index % 2 ? "nb-f-light" : "nb-f-pale"} />
      ))}
    </>
  ),
  cloud: (
    <>
      <path d="M52 86a28 28 0 0 1 4-56 42 42 0 0 1 80-2 30 30 0 0 1 12 58z" className="nb-f-cream" />
      <path d="M100 74V44M88 56l12-12 12 12" className="nb-s-c" />
      <path d="M100 88v18M52 106h96M52 106v8M148 106v8" className="nb-s-light nb-s-thin" />
      <rect x="28" y="114" width="48" height="28" className="nb-f-light" />
      <rect x="124" y="114" width="48" height="28" className="nb-f-pale" />
      <rect x="80" y="106" width="40" height="36" className="nb-f-cream" />
    </>
  ),
  money: (
    <>
      <rect x="14" y="46" width="124" height="96" className="nb-f-cream" />
      <rect x="14" y="60" width="124" height="18" className="nb-f-deep" />
      <path d="M28 98h48M28 114h30" className="nb-s-c nb-s-thin" />
      {[128, 114, 100, 86].map((y, index) => (
        <rect key={y} x="122" y={y} width="64" height="14" className={index % 2 ? "nb-f-pale" : "nb-f-light"} />
      ))}
      <circle cx="154" cy="46" r="30" className="nb-f-light" />
      <path d="M142 46l9 10 16-20" className="nb-s-deep" />
    </>
  ),
  chat: (
    <>
      <path d="M12 18h112v62H52L30 100V80H12z" className="nb-f-cream" />
      <path d="M28 38h78M28 56h52" className="nb-s-c nb-s-thin" />
      <path d="M78 74h110v52h-14v16l-20-16H78z" className="nb-f-light" />
      <circle cx="110" cy="100" r="6" className="nb-f-deep" />
      <circle cx="132" cy="100" r="6" className="nb-f-deep" />
      <circle cx="154" cy="100" r="6" className="nb-f-deep" />
    </>
  ),
  queue: (
    <>
      <path d="M14 44h40M60 44l-12-10M60 44L48 54" className="nb-s-light" />
      <rect x="72" y="16" width="112" height="54" className="nb-f-deep" />
      {[80, 114, 148].map((x, index) => (
        <g key={x}>
          <rect x={x} y="26" width="28" height="34" className={index === 1 ? "nb-f-light" : "nb-f-cream"} />
          <path d={`M${x} 26l14 14 14-14`} className="nb-s-c nb-s-thin" />
        </g>
      ))}
      <path d="M98 76v24M158 76v24" className="nb-s-light" />
      <rect x="70" y="100" width="56" height="42" className="nb-f-pale" />
      <rect x="130" y="100" width="56" height="42" className="nb-f-cream" />
      <path d="M82 116h30M82 128h18M142 116h30M142 128h18" className="nb-s-c nb-s-thin" />
    </>
  ),
};

export function PostArt({ art, className }: { art: TopicArtId | PostArtId; className?: string }) {
  if (!(art in ART)) return <TopicArt art={art as TopicArtId} className={className} />;
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {ground}
      {ART[art as PostArtId]}
    </svg>
  );
}
