import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { FONT_STACK, loadFonts, LOGO } from "@/features/share/server/card-image";
import type { Locale } from "@/lib/i18n";
import { yearStrings } from "../strings";
import { commitDay, commitsOf, ITEMS, maskOf, titleOf, type ImageFormat, type ItemId } from "../year";

// Ảnh tờ git log: ngang 1200×630 (og:image) và dọc 1080×1350 (đăng Threads). Cùng một tờ giấy in như trên trang, luôn nền sáng.
const INK = "#101b37";
const GREY = "#586681";
const LINE = "#cdd2db";
const DESK = "#f0f1f4";
const BLUE = "#1d4ed8";
const RED = "#be123c";

// JetBrains Mono (giấy phép OFL, server/fonts/OFL.txt): next/font tự tải bản cho trình duyệt nhưng satori cần file .woff trên đĩa.
const MONO_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "src/features/year-2026/server/fonts");
const MONO_STACK = `Mono, MonoVi, ${FONT_STACK}`;
type MonoFont = { name: string; data: ArrayBuffer; weight: 400; style: "normal" };
let mono: Promise<MonoFont[]> | null = null;

function loadMono() {
  mono ??= Promise.all(
    ([["latin", "Mono"], ["vietnamese", "MonoVi"]] as const).map(async ([subset, name]) => {
      const file = await fs.readFile(path.join(/*turbopackIgnore: true*/ MONO_DIR, `jetbrains-mono-${subset}-400-normal.woff`));
      return { name, data: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, weight: 400 as const, style: "normal" as const };
    }),
  ).catch((error) => {
    mono = null;
    throw error;
  });
  return mono;
}

// Ảnh của chính trang trò chơi: một tờ log mẫu.
const SAMPLE: readonly ItemId[] = ["friday", "restart", "where", "linkedin", "delete", "todo"];
const SAMPLE_MASK = maskOf(ITEMS.map((item) => SAMPLE.includes(item.id)));

export async function renderYearImage(locale: Locale, format: ImageFormat, mask: number | null) {
  const t = yearStrings(locale);
  const title = mask === null ? null : t.titles[titleOf(mask)];
  const input = { locale, name: title?.name ?? t.open, line: title?.line ?? null, mask: mask ?? SAMPLE_MASK };
  // Thiếu file mono (bản standalone quên chép) thì tờ log dùng Inter, còn hơn link chia sẻ không có ảnh.
  const [sans, code] = await Promise.all([loadFonts(), loadMono().catch((error: unknown) => (console.error("year-image: mono font", error), []))]);
  return new ImageResponse(format === "og" ? <Wide {...input} /> : <Tall {...input} />, {
    ...(format === "og" ? { width: 1200, height: 630 } : { width: 1080, height: 1350 }),
    fonts: [...sans, ...code],
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}

type Input = { locale: Locale; name: string; line: string | null; mask: number };

function Wide({ locale, name, line, mask }: Input) {
  const rows = Math.max(1, commitsOf(mask).length);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: DESK, color: INK, fontFamily: FONT_STACK }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 470, padding: "56px 0 56px 56px" }}>
        <Brand size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <span style={{ fontSize: 60, fontWeight: 700, lineHeight: 1.12, letterSpacing: -1.5, textWrap: "balance" }}>{name}</span>
          {line && <span style={{ fontSize: 26, lineHeight: 1.4, color: GREY }}>{line}</span>}
        </div>
        <span style={{ fontSize: 24, color: GREY }}>steelreed.com/nam-2026</span>
      </div>
      <div style={{ display: "flex", flex: 1, alignItems: "center", padding: "0 44px 0 40px" }}>
        <Sheet strip={32}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", minHeight: 340, padding: "26px 22px" }}>
            <Log locale={locale} mask={mask} size={20} gap={rows > 9 ? 11 : rows > 6 ? 17 : 24} />
          </div>
        </Sheet>
      </div>
    </div>
  );
}

function Tall({ locale, name, line, mask }: Input) {
  const rows = Math.max(1, commitsOf(mask).length);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: DESK, color: INK, padding: "72px 64px 56px", fontFamily: FONT_STACK }}>
      <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
        <Sheet strip={48}>
          <div style={{ display: "flex", flexDirection: "column", padding: "48px 44px 44px" }}>
            <span style={{ fontFamily: MONO_STACK, fontSize: 25, color: GREY }}>$ git show v2026</span>
            <span style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2.5, marginTop: 20, textWrap: "balance" }}>{name}</span>
            {line && <span style={{ fontSize: 34, lineHeight: 1.4, color: GREY, marginTop: 22 }}>{line}</span>}
          </div>
          <div style={{ display: "flex", borderTop: `2px dashed ${LINE}` }} />
          <div style={{ display: "flex", flexDirection: "column", padding: "40px 44px 44px" }}>
            <Log locale={locale} mask={mask} size={26} gap={rows > 9 ? 11 : rows > 6 ? 20 : 30} />
          </div>
        </Sheet>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 44 }}>
        <Brand size={44} />
        <span style={{ fontSize: 28, color: GREY }}>steelreed.com/nam-2026</span>
      </div>
    </div>
  );
}

function Brand({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg width={size} height={size} viewBox="0 0 24 24">
        <rect width="24" height="24" rx="4.5" fill="#1e40af" />
        <path d={LOGO} fill="#fff" />
      </svg>
      <span style={{ fontSize: size * 0.66, fontWeight: 700 }}>SteelReed</span>
    </div>
  );
}

function Sheet({ strip, children }: { strip: number; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", width: "100%", background: "#fff", border: `2px solid ${LINE}`, borderRadius: 20, overflow: "hidden" }}>
      <Holes strip={strip} side="left" />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>{children}</div>
      <Holes strip={strip} side="right" />
    </div>
  );
}

// Số lỗ nhiều hơn chiều cao tờ dài nhất; phần thừa bị khung cắt.
function Holes({ strip, side }: { strip: number; side: "left" | "right" }) {
  const hole = strip * 0.42;
  return (
    <div style={{ display: "flex", position: "relative", width: strip, flexShrink: 0, [side === "left" ? "borderRight" : "borderLeft"]: `2px dashed ${LINE}` }}>
      {Array.from({ length: 40 }, (_, index) => (
        <div key={index} style={{ position: "absolute", left: (strip - hole) / 2 - 1, top: strip * 0.5 + index * strip, width: hole, height: hole, borderRadius: hole, background: DESK, border: `2px solid ${LINE}` }} />
      ))}
    </div>
  );
}

function Log({ locale, mask, size, gap }: { locale: Locale; mask: number; size: number; gap: number }) {
  const t = yearStrings(locale);
  const commits = commitsOf(mask);
  if (commits.length === 0) return <span style={{ fontFamily: MONO_STACK, fontSize: size + 2, lineHeight: 1.5, color: RED }}>{t.empty}</span>;
  const node = size * 0.6;
  const height = size * 1.4 + gap;
  return (
    <div style={{ display: "flex", flexDirection: "column", fontFamily: MONO_STACK, fontSize: size }}>
      {commits.map((commit, order) => (
        <div key={commit.id} style={{ display: "flex", position: "relative", alignItems: "center", height }}>
          <div style={{ position: "absolute", left: node / 2 - 1.5, top: order === 0 ? height / 2 : 0, height: order === 0 || order === commits.length - 1 ? height / 2 : height, width: commits.length === 1 ? 0 : 3, background: LINE }} />
          <div style={{ width: node, height: node, borderRadius: node, background: BLUE, flexShrink: 0 }} />
          <span style={{ color: GREY, marginLeft: size * 0.75, flexShrink: 0 }}>{commitDay(locale, commit)}</span>
          <span style={{ marginLeft: size * 0.75, whiteSpace: "nowrap" }}>{t.items[commit.id].commit}</span>
        </div>
      ))}
    </div>
  );
}
