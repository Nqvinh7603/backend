import "server-only";
import { ImageResponse } from "next/og";
import { FONT_STACK, loadFonts, LOGO } from "@/features/share/server/card-image";
import { logoData } from "@/features/share/server/logo-data";
import type { Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { MENTOR_PATH } from "../paths";
import { mentorStages } from "../stages";
import { mentorStrings } from "../strings";

// Ảnh chia sẻ của /mentor/: tên trang thật lớn trên nền xanh nhạt, sáu chặng với logo thật bên phải. satori chỉ hiểu khung flex và không đọc token.
export async function mentorCard(locale: Locale) {
  const t = mentorStrings(locale);
  const parts = await Promise.all(mentorStages(locale).map(async ({ weeks, logos }) => ({ weeks, logos: await Promise.all(logos.slice(0, 2).map(logoData)) })));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#e6eefe", color: "#0f172a", fontFamily: FONT_STACK }}>
        <div style={{ width: 560, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 0 56px 56px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="48" height="48" viewBox="0 0 24 24">
              <rect width="24" height="24" rx="4.5" fill="#1e40af" />
              <path d={LOGO} fill="#fff" />
            </svg>
            <span style={{ fontSize: 30, fontWeight: 700 }}>SteelReed</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1 }}>Mentor</span>
            <span style={{ fontSize: 184, fontWeight: 700, lineHeight: 1, letterSpacing: -8, color: "#1d4ed8" }}>1:1</span>
            <span style={{ marginTop: 12, fontSize: 28, lineHeight: 1.4, color: "#3b4a63" }}>{t.lead}</span>
          </div>
          <span style={{ fontSize: 28, fontWeight: 700, color: "#1d4ed8" }}>{`${SITE_HOST}${MENTOR_PATH.replace(/\/$/, "")}`}</span>
        </div>
        <div style={{ position: "absolute", top: 56, left: 660, width: 484, height: 518, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignContent: "space-between" }}>
          {parts.map(({ weeks, logos }) => (
            <div key={weeks} style={{ width: 234, height: 162, display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", padding: "18px 20px", borderRadius: 20 }}>
              <div style={{ display: "flex", height: 56, gap: 16 }}>
                {logos.map(
                  (src, index) =>
                    // eslint-disable-next-line @next/next/no-img-element -- satori chỉ vẽ <img>
                    src && <img key={index} src={src} alt="" width={56} height={56} style={{ objectFit: "contain" }} />,
                )}
                {logos.length === 0 && (
                  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z" />
                    <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1" />
                  </svg>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                <span style={{ fontSize: 24, color: "#46556f" }}>{t.week}</span>
                <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>{weeks}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
