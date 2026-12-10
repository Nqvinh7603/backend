import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { WORDMARK } from "@/features/brand/logo";
import { FONT_STACK, loadFonts, LOGO } from "@/features/share/server/card-image";
import type { Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import generated from "../questions.generated.json";
import { matchedKeys, type QuestionMap } from "../questions";
import { CARD_VARIANTS, cardText, logoTechs, type CardVariant } from "../share-card";
import { techById } from "../techs";

// Ảnh khoe stack (share-card.ts): nền navy phẳng, logo công nghệ trong ô trắng, số câu lớn. Số câu tự đếm từ ánh xạ câu
// dựng lúc build, không nhận từ URL. Không có tên dự án hay người dùng.
const LOGO_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "public/icons/logos");
const logos = new Map<string, Promise<string | null>>();

function logoData(logo: string) {
  let pending = logos.get(logo);
  if (!pending) {
    pending = fs.readFile(path.join(/*turbopackIgnore: true*/ LOGO_DIR, `${logo}.svg`)).then(
      (file) => `data:image/svg+xml;base64,${file.toString("base64")}`,
      () => null,
    );
    logos.set(logo, pending);
  }
  return pending;
}

const NAVY = "#1e3a8a";
const SOFT = "#bfdbfe";

export function stackQuestionCount(ids: string[]) {
  return matchedKeys(generated as unknown as QuestionMap, ids).size;
}

export async function renderStackCard(locale: Locale, variant: CardVariant, ids: string[]) {
  const { width, height } = CARD_VARIANTS[variant];
  const isTall = variant === "tall";
  const text = cardText(locale, ids, stackQuestionCount(ids), SITE_HOST);
  const tiles = (await Promise.all(logoTechs(ids).map(async (id) => ({ id, src: await logoData(techById(id)?.logo ?? "") })))).filter((tile): tile is { id: string; src: string } => Boolean(tile.src));
  const tile = isTall ? 150 : 92;
  const s = isTall ? 1.6 : 1;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: NAVY, color: "#fff", padding: isTall ? "96px 88px" : "60px 72px", fontFamily: FONT_STACK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 * s }}>
          <svg width={48 * s} height={48 * s} viewBox="0 0 24 24">
            <rect width="24" height="24" fill="#fff" />
            <path d={LOGO} fill={NAVY} />
          </svg>
          <span style={{ fontSize: 30 * s, fontWeight: 700, letterSpacing: "-0.035em" }}>{WORDMARK}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: isTall ? 40 : 16 }}>
          <span style={{ fontSize: 30 * s, color: SOFT }}>{text.eyebrow}</span>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 20 }}>
            <span style={{ fontSize: isTall ? (text.headline.length > 34 ? 68 : 84) : text.headline.length > 34 ? 42 : 56, fontWeight: 700, lineHeight: 1.15 }}>{text.headline}</span>
            {text.more && <span style={{ fontSize: 30 * s, color: SOFT }}>{text.more}</span>}
          </div>
          {tiles.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: isTall ? 28 : 16, marginTop: isTall ? 24 : 4 }}>
              {tiles.map(({ id, src }) => (
                <div key={id} style={{ width: tile, height: tile, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- satori chỉ vẽ <img> */}
                  <img src={src} alt="" width={tile * 0.6} height={tile * 0.6} style={{ objectFit: "contain" }} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: isTall ? "column" : "row", alignItems: isTall ? "flex-start" : "flex-end", justifyContent: "space-between", gap: isTall ? 48 : 24 }}>
          <div style={{ display: "flex", flexDirection: isTall ? "column" : "row", alignItems: isTall ? "flex-start" : "baseline", gap: isTall ? 8 : 20 }}>
            <span style={{ fontSize: isTall ? 220 : 120, fontWeight: 700, lineHeight: 1 }}>{text.count}</span>
            <span style={{ fontSize: isTall ? 56 : 38, color: "#dbeafe" }}>{text.countLabel}</span>
          </div>
          <span style={{ fontSize: 28 * s, color: SOFT }}>{text.site}</span>
        </div>
      </div>
    ),
    { width, height, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
