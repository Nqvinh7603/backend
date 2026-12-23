import "server-only";
import { ImageResponse } from "next/og";
import { FONT_STACK, loadFonts, LOGO } from "@/features/share/server/card-image";
import type { Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { piecesOf } from "../marks";
import { JD_PATH } from "../pitch";
import { readJd } from "../read-jd";
import { jdStrings } from "../strings";

const INK = { must: "#fddf8a", plus: "#c5dafc" };
const LINES = 7;

// Ảnh chia sẻ của /jd/: đúng hình trên trang, tin tuyển dụng đã tô bút trên nền navy. satori không ngắt dòng giữa các thẻ, nên mỗi
// dòng là một hàng flex và mỗi từ một ô.
export async function jdCard(locale: Locale) {
  const t = jdStrings(locale);
  const text = t.sampleNeeds.split("\n").slice(0, LINES).join("\n");
  const lines: { word: string; ink?: string }[][] = [[]];
  for (const piece of piecesOf(text, readJd(text))) {
    const ink = piece.kind === "mark" ? INK[piece.strength] : undefined;
    piece.text.split("\n").forEach((part, index) => {
      if (index > 0) lines.push([]);
      const words = ink ? [part] : part.split(/(?<=\s)/);
      lines.at(-1)!.push(...words.filter(Boolean).map((word) => ({ word, ink })));
    });
  }
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0f1d47", color: "#ffffff", fontFamily: FONT_STACK }}>
        <div style={{ width: 520, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 0 56px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="48" height="48" viewBox="0 0 24 24">
              <rect width="24" height="24" fill="#1e40af" />
              <path d={LOGO} fill="#fff" />
            </svg>
            <span style={{ fontSize: 30, fontWeight: 700 }}>SteelReed</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {t.imageTitle.map((line) => (
              <span key={line} style={{ fontSize: locale === "vi" ? 84 : 66, fontWeight: 700, lineHeight: 1.12, letterSpacing: -2 }}>
                {line}
              </span>
            ))}
            <span style={{ marginTop: 24, fontSize: 28, lineHeight: 1.4, color: "#dbe4fb" }}>{t.imageLead}</span>
          </div>
          <span style={{ fontSize: 28, fontWeight: 700, color: "#fddf8a" }}>{`${SITE_HOST}${JD_PATH.replace(/\/$/, "")}`}</span>
        </div>
        <div style={{ position: "absolute", top: 56, right: 0, width: 592, height: 574, display: "flex", flexDirection: "column", background: "#ffffff", color: "#14213f", padding: "36px 12px 0 40px", fontSize: 28 }}>
          {lines.map((line, index) => (
            <div key={index} style={{ display: "flex", flexWrap: "wrap", marginBottom: 14, fontWeight: index === 0 ? 700 : 400 }}>
              {line.map(({ word, ink }, at) => (
                <span key={at} style={{ whiteSpace: "pre", lineHeight: 1.5, ...(ink ? { background: ink, margin: "0 2px", padding: "0 3px" } : {}) }}>
                  {word}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
