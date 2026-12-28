import type { ReactNode } from "react";
import { isTechArt, TechLogo, type TechArtId } from "@/features/interview/tech-logo";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";

// Hình riêng cho bài viết, thêm vào bộ hình chủ đề (TopicArt): cùng khung 200×160, cùng nét, đứng trên thanh nền đậm ở y = 142.
// Bài gắn với công nghệ dùng logo thật (tech-logo.tsx).
type DrawnArtId = "clock" | "money" | "chat";
export type PostArtId = DrawnArtId | Extract<TechArtId, "api" | "shield" | "git" | "kubernetes" | "monitor" | "network" | "memory" | "cloud" | "queue">;

const ground = <rect x="8" y="142" width="184" height="8" className="nb-f-deep" />;

const ART: Record<DrawnArtId, ReactNode> = {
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
};

export function PostArt({ art, className }: { art: TopicArtId | PostArtId; className?: string }) {
  if (isTechArt(art)) return <TechLogo art={art} className={className} />;
  if (!(art in ART)) return <TopicArt art={art as TopicArtId} className={className} />;
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" focusable="false">
      {ground}
      {ART[art as DrawnArtId]}
    </svg>
  );
}
