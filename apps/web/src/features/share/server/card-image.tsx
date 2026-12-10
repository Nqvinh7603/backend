import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { LOGO_PATHS, WORDMARK } from "@/features/brand/logo";

// Ảnh chia sẻ 1200×630 (og:image) vẽ khi có người gọi, cache ở trình duyệt / CDN: câu hỏi phỏng vấn free và điểm trắc nghiệm.
// Chỉ vẽ chữ công khai (tên câu, cấp độ, chủ đề, điểm), không bao giờ có đáp án. Font Inter đủ ba subset để có dấu tiếng Việt.
const FONT_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "node_modules/@fontsource/inter/files");
type Font = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;
const SUBSETS = [["latin", "Inter"], ["latin-ext", "InterExt"], ["vietnamese", "InterVi"]] as const;
export const FONT_STACK = "Inter, InterExt, InterVi";

export function loadFonts() {
  fonts ??= Promise.all(
    // Mỗi subset một tên họ font, khai báo chuỗi dự phòng FONT_STACK: satori chọn font theo từng ký tự trong chuỗi đó,
    // nên chữ có dấu (subset vietnamese / latin-ext) vẫn đúng độ đậm. Cùng một tên cho cả ba subset thì chữ có dấu bị rơi độ đậm.
    SUBSETS.flatMap(([subset, name]) =>
      ([400, 700] as const).map(async (weight) => {
        const file = await fs.readFile(path.join(/*turbopackIgnore: true*/ FONT_DIR, `inter-${subset}-${weight}-normal.woff`));
        return { name, data: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, weight, style: "normal" as const };
      }),
    ),
  ).catch((error) => {
    fonts = null;
    throw error;
  });
  return fonts;
}

// Dấu Reed Bars gộp một path (LOGO_PATHS trong features/brand/logo.tsx).
export const LOGO = LOGO_PATHS.join(" ");

export type CardInput = { eyebrow: string; title: string; highlight?: string; footer: string };

export async function renderCard({ eyebrow, title, highlight, footer }: CardInput) {
  const size = title.length > 90 ? 50 : title.length > 60 ? 58 : 66;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0f172a", color: "#e2e8f0", padding: "64px 72px", fontFamily: FONT_STACK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="48" height="48" viewBox="0 0 24 24">
            <rect width="24" height="24" fill="#1e40af" />
            <path d={LOGO} fill="#fff" />
          </svg>
          <span style={{ fontSize: 30, fontWeight: 700, color: "#fff", letterSpacing: "-0.035em" }}>{WORDMARK}</span>
          <span style={{ fontSize: 26, color: "#93c5fd", marginLeft: 12 }}>{eyebrow}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {highlight && <span style={{ fontSize: 120, fontWeight: 700, color: "#93c5fd", lineHeight: 1 }}>{highlight}</span>}
          <span style={{ fontSize: highlight ? 52 : size, fontWeight: 700, color: "#fff", lineHeight: 1.2 }}>{title}</span>
        </div>
        <span style={{ fontSize: 28, color: "#cbd5e1" }}>{footer}</span>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
  );
}
