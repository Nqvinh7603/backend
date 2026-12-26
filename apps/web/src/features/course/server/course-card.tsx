import "server-only";
import { ImageResponse } from "next/og";
import { FONT_STACK, loadFonts, LOGO } from "@/features/share/server/card-image";
import { logoData } from "@/features/share/server/logo-data";
import type { Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { courseContent } from "../catalog";
import type { CourseSlug } from "../gate";

// Ảnh chia sẻ của một khoá: tên khoá và các phần với logo thật. satori chỉ hiểu khung flex và không đọc token.
export async function courseCard(locale: Locale, slug: CourseSlug) {
  const content = courseContent(slug, locale);
  const parts = await Promise.all(content.parts.map(async (part) => ({ title: part.title, logos: await Promise.all(part.logos.map((logo) => logoData(logo.file))) })));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#ffffff", color: "#0f172a", fontFamily: FONT_STACK, padding: 56 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="48" height="48" viewBox="0 0 24 24">
              <rect width="24" height="24" rx="4.5" fill="#1e40af" />
              <path d={LOGO} fill="#fff" />
            </svg>
            <span style={{ fontSize: 30, fontWeight: 700 }}>SteelReed</span>
          </div>
          <span style={{ fontSize: 26, color: "#46556f" }}>{`${SITE_HOST}/courses`}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.12, letterSpacing: -1.5 }}>{content.title}</span>
          <span style={{ marginTop: 14, fontSize: 27, lineHeight: 1.4, color: "#46556f" }}>{content.pitch}</span>
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {parts.map((part) => (
            <div key={part.title} style={{ flex: 1, height: 190, display: "flex", flexDirection: "column", justifyContent: "space-between", border: "2px solid #e2e8f0", borderRadius: 24, padding: 22 }}>
              <div style={{ display: "flex", gap: 14 }}>
                {part.logos.map(
                  (src, index) =>
                    // eslint-disable-next-line @next/next/no-img-element -- satori chỉ vẽ <img>
                    src && <img key={index} src={src} alt="" width={56} height={56} style={{ objectFit: "contain" }} />,
                )}
              </div>
              <span style={{ fontSize: 23, fontWeight: 700, lineHeight: 1.3 }}>{part.title}</span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
