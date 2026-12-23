import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { piecesOf } from "./marks";
import { readJd } from "./read-jd";
import { JD_PATH, jdPitch } from "./pitch";
import { jdStrings } from "./strings";
import "./jd-paper.css";
import "./jd-pitch.css";

// Lời mời ở trang chủ của khách: đoạn yêu cầu của một JD, nét bút đã tô đúng chữ trang nhận ra được. Chạy ở server, không thêm
// JavaScript nào cho trang chủ.
export function JdPitch({ locale }: { locale: Locale }) {
  const t = jdStrings(locale);
  const pitch = jdPitch(locale);
  const pieces = piecesOf(t.sampleNeeds, readJd(t.sampleNeeds));
  return (
    <section className="jd-pitch" aria-labelledby="home-jd">
      <div className="jd-pitch-text">
        <h2 id="home-jd" className="text-title-sm font-semibold text-balance text-foreground sm:text-title">
          {pitch.title}
        </h2>
        <p className="mt-3 max-w-xl text-lead text-pretty text-foreground">{pitch.lead}</p>
        <Button asChild size="lg" className="mt-6">
          <Link href={localePath(locale, JD_PATH)}>
            {t.title}
            <ArrowRight />
          </Link>
        </Button>
      </div>
      <div className="jd-paper jd-pitch-paper" aria-hidden="true">
        {pieces.map((piece) =>
          piece.kind === "mark" ? (
            <mark key={piece.start} className="jd-mark" data-strength={piece.strength} style={{ "--i": 0 } as CSSProperties}>
              {piece.text}
            </mark>
          ) : (
            <span key={piece.start}>{piece.text}</span>
          ),
        )}
      </div>
    </section>
  );
}
