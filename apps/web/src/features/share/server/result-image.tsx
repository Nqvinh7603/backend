import "server-only";
import { ImageResponse } from "next/og";
import { levelTestStrings } from "@/features/level-test/strings";
import { FONT_STACK, LOGO, loadFonts } from "./card-image";
import { resultCardStrings, shareHeadline, shareLevelLabel, type ResultShare, type ShareArea } from "../result-card";

// Ảnh 1200×630 của thẻ kết quả (og:image và nút Tải ảnh): nền navy, chữ Inter, như một tấm phiếu điểm. Trái: loại thẻ,
// tiêu đề, tên câu hoặc cấp độ; phải: điểm cỡ lớn với mười vạch (AI chấm) hoặc thanh điểm từng mảng (Kiểm tra trình độ).
// Chỉ vẽ dữ liệu công khai của thẻ, không có bài làm.
const NAVY = "#0f172a";
const PANEL = "#1e293b";
const LINE = "#334155";
const MUTED = "#94a3b8";
const TEXT = "#e2e8f0";
const ACCENT = "#93c5fd";
const BRAND = "#1e40af";
const SUCCESS = "#86efac";

function clip(text: string, max: number) {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export async function renderResultImage(share: ResultShare) {
  const t = resultCardStrings(share.lang);
  const headline = shareHeadline(share.lang, share);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: NAVY, color: TEXT, padding: "56px 64px", fontFamily: FONT_STACK }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <svg width="40" height="40" viewBox="0 0 24 24">
            <rect width="24" height="24" rx="4.5" fill={BRAND} />
            <path d={LOGO} fill="#fff" />
          </svg>
          <span style={{ fontSize: 26, fontWeight: 700, color: "#fff" }}>SteelReed</span>
          <span style={{ fontSize: 22, color: MUTED, marginLeft: 8 }}>{share.aiGrade ? t.aiEyebrow : t.levelEyebrow}</span>
        </div>
        <div style={{ display: "flex", flex: 1, gap: 48, marginTop: 40 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 40, fontWeight: 700, color: "#fff", lineHeight: 1.2 }}>{clip(headline, 70)}</span>
            {share.aiGrade ? <AiLeft share={share} /> : <LevelLeft share={share} />}
          </div>
          {share.aiGrade ? <AiScore share={share} /> : <LevelScore share={share} />}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${LINE}`, paddingTop: 22, fontSize: 24 }}>
          <span style={{ color: TEXT }}>{share.aiGrade ? t.aiCta : t.levelCta}</span>
          <span style={{ color: ACCENT, fontWeight: 700 }}>{t.footer}</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts(), headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-if-error=604800" } },
  );
}

// Dấu tích vẽ bằng SVG: bộ font Inter đã nhúng (latin, latin-ext, vietnamese) không có ký tự ✓.
function CheckMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, marginTop: 2 }}>
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={SUCCESS} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AiLeft({ share }: { share: ResultShare }) {
  const t = resultCardStrings(share.lang);
  const grade = share.aiGrade!;
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 22, gap: 18 }}>
      <span style={{ fontSize: 28, color: ACCENT, lineHeight: 1.3 }}>{clip(grade.title, 110)}</span>
      {grade.strengths.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
          <span style={{ fontSize: 20, color: MUTED }}>{t.strengths}</span>
          {grade.strengths.map((point) => (
            <div key={point} style={{ display: "flex", gap: 12, fontSize: 23, color: TEXT, lineHeight: 1.3 }}>
              <CheckMark size={24} />
              <span style={{ display: "flex", flex: 1 }}>{clip(point, 80)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AiScore({ share }: { share: ResultShare }) {
  const t = resultCardStrings(share.lang);
  const grade = share.aiGrade!;
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 320, padding: "28px 32px", background: PANEL, border: `1px solid ${LINE}` }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
        <span style={{ fontSize: 132, fontWeight: 700, color: "#fff", lineHeight: 1 }}>{grade.score}</span>
        <span style={{ fontSize: 44, color: MUTED, paddingBottom: 12 }}>/10</span>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 22 }}>
        {Array.from({ length: 10 }, (_, index) => (
          <div key={index} style={{ display: "flex", flex: 1, height: 10, background: index < grade.score ? ACCENT : LINE }} />
        ))}
      </div>
      <span style={{ fontSize: 24, fontWeight: 700, marginTop: 20, color: grade.passed ? SUCCESS : MUTED }}>{grade.passed ? t.passed : t.failed}</span>
    </div>
  );
}

function LevelLeft({ share }: { share: ResultShare }) {
  const t = resultCardStrings(share.lang);
  const result = share.levelTest!;
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 26, gap: 14 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 20 }}>
        <span style={{ fontSize: 96, fontWeight: 700, color: ACCENT, lineHeight: 1 }}>{shareLevelLabel(result.level)}</span>
      </div>
      <div style={{ display: "flex", gap: 18, fontSize: 28, color: TEXT }}>
        <span>{t.scoreOf100(result.score)}</span>
        {result.verified && (
          <span style={{ display: "flex", alignItems: "center", gap: 8, color: SUCCESS, fontWeight: 700 }}>
            <CheckMark size={26} />
            {t.verified}
          </span>
        )}
      </div>
    </div>
  );
}

function LevelScore({ share }: { share: ResultShare }) {
  const t = resultCardStrings(share.lang);
  const names = levelTestStrings(share.lang).areas as Record<string, string>;
  const result = share.levelTest!;
  const rows: ShareArea[] = result.areas.length > 0 ? result.areas : result.weakArea ? [result.weakArea] : [];
  if (rows.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 440, padding: "24px 28px", background: PANEL, border: `1px solid ${LINE}`, gap: rows.length > 4 ? 10 : 16 }}>
      <span style={{ fontSize: 20, color: MUTED, marginBottom: 6 }}>{result.areas.length > 0 ? t.areas : t.weakArea}</span>
      {rows.slice(0, 7).map((row) => (
        <div key={row.area} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, color: TEXT }}>
            <span>{clip(names[row.area] ?? row.area, 30)}</span>
            <span style={{ color: MUTED }}>{`${row.percent}%`}</span>
          </div>
          <div style={{ display: "flex", height: 8, background: LINE }}>
            <div style={{ display: "flex", width: `${Math.max(0, Math.min(100, row.percent))}%`, background: ACCENT }} />
          </div>
        </div>
      ))}
    </div>
  );
}
