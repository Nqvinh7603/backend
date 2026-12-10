// Vẽ mọi tài sản tĩnh của logo SteelReed từ một path (LOGO_PATHS, giống features/brand/logo.tsx).
// Chạy: node scripts/build-brand-assets.mjs → public/
//   favicon.svg, favicon.ico (16/32/48), apple-touch-icon.png (+ icons/apple-touch-icon.png), icons/icon-192|512.png,
//   icons/maskable-512.png (dấu trong vùng an toàn 80%), email/logo@2x.png (64×64, hiện 32×32; email không dùng được SVG),
//   brand/steelreed-lockup.svg và -dark.svg (ô logo + chữ "steelreed" Inter 700, khít -0.035em, đã đổi thành nét).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = join(ROOT, "public");
mkdirSync(join(PUBLIC, "icons"), { recursive: true });
mkdirSync(join(PUBLIC, "email"), { recursive: true });
mkdirSync(join(PUBLIC, "brand"), { recursive: true });

// Phải khớp LOGO_PATHS trong src/features/brand/logo.tsx (test brand-assets.test.ts kiểm).
export const LOGO_PATHS = ["M3.5 20.5H8V17L3.5 11.5Z", "M9.75 20.5H14.25V13.5L9.75 8Z", "M16 20.5H20.5V9L18.85 6.98V13H17.65V5.52L16 3.5Z"];
const NAVY = "#1e40af";
const NAVY_DARK = "#2563eb";
const mark = (fill) => LOGO_PATHS.map((d) => `<path d="${d}" fill="${fill}"/>`).join("");

// Ô logo trên lưới 24: dấu (3.5–20.5) phóng 1.06 quanh tâm để ở 16px thanh rộng ~3px.
const tile = (size, { rx = 0, scale = 1.06, bg = NAVY } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24"><rect width="24" height="24" rx="${rx}" fill="${bg}"/><g transform="translate(12 12) scale(${scale}) translate(-12 -12)">${mark("#fff")}</g></svg>`;

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * Math.max(1, Math.ceil(size / 24)) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

// favicon.svg: ô bo 4.5/24 (≈ 6/32) như tab trình duyệt quen thấy.
writeFileSync(join(PUBLIC, "favicon.svg"), tile(32, { rx: 4.5 }) + "\n");

// favicon.ico: gói PNG 16/32/48 (ICO cho phép ảnh PNG bên trong).
const icoSizes = [16, 32, 48];
const icoImages = await Promise.all(icoSizes.map((size) => png(tile(size, { rx: 4.5 }), size)));
const header = Buffer.alloc(6 + 16 * icoSizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(icoSizes.length, 4);
let offset = header.length;
icoSizes.forEach((size, i) => {
  const entry = 6 + 16 * i;
  header.writeUInt8(size, entry);
  header.writeUInt8(size, entry + 1);
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(icoImages[i].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += icoImages[i].length;
});
writeFileSync(join(PUBLIC, "favicon.ico"), Buffer.concat([header, ...icoImages]));

// Icon cài app: nền tràn mép (iOS, Android tự bo). "any" dấu to vừa; maskable dấu ≈ 45% để nằm gọn trong vòng an toàn 80%.
const apple = await png(tile(180), 180);
writeFileSync(join(PUBLIC, "apple-touch-icon.png"), apple);
writeFileSync(join(PUBLIC, "icons", "apple-touch-icon.png"), apple);
writeFileSync(join(PUBLIC, "icons", "icon-192.png"), await png(tile(192), 192));
writeFileSync(join(PUBLIC, "icons", "icon-512.png"), await png(tile(512), 512));
writeFileSync(join(PUBLIC, "icons", "maskable-512.png"), await png(tile(512, { scale: 0.64 }), 512));

// Email: ô vuông góc như BrandBadge.
writeFileSync(join(PUBLIC, "email", "logo@2x.png"), await png(tile(64, { scale: 0.92 }), 64));

// Lockup B: chữ thường Inter 700 đổi thành nét (giống nhau mọi máy, không cần font).
const fonts = ["latin", "latin-ext"].map((subset) => opentype.parse(new Uint8Array(readFileSync(join(ROOT, `node_modules/@fontsource/inter/files/inter-${subset}-700-normal.woff`))).buffer));
function wordPath(text, x, baseline, size, tracking) {
  const font = fonts[0];
  let cursor = x;
  let previous;
  const parts = [];
  for (const char of text) {
    const glyph = font.charToGlyph(char);
    if (previous) cursor += font.getKerningValue(previous, glyph) * (size / font.unitsPerEm);
    const d = glyph.getPath(cursor, baseline, size).commands.map((c) => {
      const n = (v) => Number(v.toFixed(2));
      if (c.type === "M" || c.type === "L") return `${c.type}${n(c.x)} ${n(c.y)}`;
      if (c.type === "Q") return `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}`;
      if (c.type === "C") return `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}`;
      return "Z";
    }).join("");
    parts.push(d);
    cursor += glyph.advanceWidth * (size / font.unitsPerEm) + tracking;
    previous = glyph;
  }
  return { d: parts.join(""), width: cursor - tracking - x };
}
for (const [name, ink, bg] of [["steelreed-lockup", "#0f172a", NAVY], ["steelreed-lockup-dark", "#e6eaf3", NAVY_DARK]]) {
  // Theo lockup B: chữ cao 0.56 ô, cách ô 0.3 ô.
  const word = wordPath("steelreed", 49, 28.3, 22, -0.035 * 22);
  const width = Math.ceil(49 + word.width + 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="40" viewBox="0 0 ${width} 40" role="img" aria-label="SteelReed"><rect x="2" y="2" width="36" height="36" fill="${bg}"/><g transform="translate(2 2) scale(1.5)">${mark("#fff")}</g><path d="${word.d}" fill="${ink}"/></svg>`;
  writeFileSync(join(PUBLIC, "brand", `${name}.svg`), svg + "\n");
}
console.log("brand assets written");
