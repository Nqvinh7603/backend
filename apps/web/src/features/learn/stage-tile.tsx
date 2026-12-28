import { isTechArt, TechMark } from "@/features/interview/tech-logo";
import { TopicArt, type TopicArtId } from "@/features/interview/topic-art";
import { ENTRIES } from "./path";
import { learnStrings } from "./strings";
import type { Locale } from "@/lib/i18n";
import "./home-path.css";

// Hai mảnh của con đường, dùng ở trang chủ và Lộ trình: ô logo của một chặng, và biển "bắt đầu ở đây" cắm trên ba chặng.
export function StageTile({ art, children }: { art: TopicArtId; children?: React.ReactNode }) {
  return (
    <span className="hp-tile">
      {isTechArt(art) ? <TechMark art={art} className="hp-mark" /> : <TopicArt art={art} className="hp-art" />}
      {children}
    </span>
  );
}

export function StageSign({ locale, stageId }: { locale: Locale; stageId: string }) {
  const key = ENTRIES.find((entry) => entry.stage === stageId)?.key;
  return key ? <span className="hp-sign">{learnStrings(locale).home.signs[key]}</span> : null;
}
