// Vẽ ảnh bìa riêng cho từng bài (vi + en) và cho từng chặng lộ trình.
// Chạy: node scripts/build-post-covers.mjs [slug]   (sau khi thêm/sửa bài, đổi tiêu đề hay coverIcon)
// CI (job web của platform.yml) chạy bản đầy đủ trước test và next build, nên bìa chưa commit vẫn vào image.
//
// Ra:
//   public/covers/posts/<lang>/<slug>.svg   bìa 1200×630 cho card và đầu bài (chữ đã đổi thành nét: hiển thị giống nhau mọi máy)
//   public/covers/og/<lang>/<slug>.png      cùng bìa dạng PNG cho og:image (LinkedIn, Facebook không đọc SVG)
//   public/covers/stages/<lang>/<id>.svg    bìa chặng (trang Lộ trình)
//   public/covers/backdrops/<id>.svg        nền chặng không chữ (bìa thẻ nhóm trang Phỏng vấn)
//   public/covers/og/<lang>/_site.png       ảnh chia sẻ chung của site (trang chủ, thư viện, từ vựng…)
//   src/features/posts/cover-overrides.json slug → ảnh tự làm
// Ảnh tự làm: đặt public/covers/<slug>.(png|jpg|webp); script dùng nó cho card và cắt 1200×630 cho og:image.
//
// Bố cục: nền màu chặng + hoạ tiết nét mảnh của chặng, chữ trắng bên trái (dòng nhỏ / tiêu đề ngắn 2–3 dòng / dòng phụ),
// ô vuông trắng bên phải chứa logo công nghệ (Simple Icons, CC0) hoặc hình nét (Lucide, ISC). Chữ Inter (OFL).
// Card cắt bìa về 16:9 (bỏ 40px mỗi bên) nên mọi thứ nằm trong x 72…1128.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import opentype from "opentype.js";
import sharp from "sharp";
import * as simpleIcons from "simple-icons";
import { stages } from "../../../src/data/roadmap.ts";
import { AREA_THEMES, STAGE_THEMES, balanceLines, coverText, coverTheme, resolvePostCover, sharedHeads, shortenCandidates, stageCoverIcon } from "../src/features/posts/covers.ts";
import { areaNames } from "../../../src/lib/taxonomy.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = join(ROOT, "../../src/content/posts");
const PUBLIC = join(ROOT, "public");
const W = 1200;
const H = 630;
const LOCALES = ["vi", "en"];
const BRAND = { vi: "SteelReed", en: "SteelReed" };
// Dấu SteelReed (giống LOGO_PATHS trong src/features/brand/logo.tsx), lưới 24.
const LOGO_PATHS = ["M4 4h13v3.5H7.5v2.75H11v3.5H4z", "M13 10.25h7V20H7v-3.5h9.5v-2.75H13z"];
// Ảnh chia sẻ chung của site (og:image cho trang không có bìa riêng): public/covers/og/<lang>/_site.png (lib/seo.ts siteOgImage).
const SITE_COVER = {
  vi: { label: "Java backend", main: "Ôn phỏng vấn Java backend", sub: "Từ Junior lên Senior, mỗi ngày một chút" },
  en: { label: "Java backend", main: "Java backend interview prep", sub: "From Junior to Senior, a little every day" },
};
const only = process.argv[2];

// ---------- Font: Inter, ba bộ con (latin, latin-ext, vietnamese); ký tự nào lấy ở bộ có nó ----------
const fontFiles = (weight) => ["latin", "latin-ext", "vietnamese"].map((subset) => join(ROOT, `node_modules/@fontsource/inter/files/inter-${subset}-${weight}-normal.woff`));
const loadFont = (weight) => fontFiles(weight).map((file) => opentype.parse(new Uint8Array(readFileSync(file)).buffer));
const FONTS = { 800: loadFont(800), 600: loadFont(600) };

function glyphFor(weight, char) {
  for (const [index, font] of FONTS[weight].entries()) {
    const glyph = font.charToGlyph(char);
    if (glyph && glyph.index > 0) return { font, glyph, id: `${weight}-${index}-${glyph.index}` };
  }
  const font = FONTS[weight][0];
  return { font, glyph: font.charToGlyph("?"), id: `${weight}-0-q` };
}

function measure(text, size, weight) {
  let width = 0;
  let previous;
  for (const char of text.normalize("NFC")) {
    const item = glyphFor(weight, char);
    if (previous && previous.font === item.font) width += item.font.getKerningValue(previous.glyph, item.glyph) * (size / item.font.unitsPerEm);
    width += item.glyph.advanceWidth * (size / item.font.unitsPerEm);
    previous = item;
  }
  return width;
}

// toPathData của opentype.js dính số khi gặp -0 ("568" + "0" → "5680"), nên tự ghép lệnh với khoảng trắng.
function pathData(commands) {
  const n = (value) => String(Math.round(value) || 0);
  return commands
    .map((c) => (c.type === "Z" ? "Z" : c.type === "Q" ? `Q${n(c.x1)} ${n(c.y1)} ${n(c.x)} ${n(c.y)}` : c.type === "C" ? `C${n(c.x1)} ${n(c.y1)} ${n(c.x2)} ${n(c.y2)} ${n(c.x)} ${n(c.y)}` : `${c.type}${n(c.x)} ${n(c.y)}`))
    .join("");
}

// Mỗi glyph vẽ một lần trong <defs> (1 đơn vị = 1/256 em: đủ mịn ở cỡ 72px, file nhỏ), các chỗ dùng là <use> có scale.
const GLYPH_EM = 256;
function textRun(defs, text, x, y, size, weight, fill, opacity = 1) {
  const uses = [];
  let cursor = x;
  let previous;
  for (const char of text.normalize("NFC")) {
    const item = glyphFor(weight, char);
    const em = size / item.font.unitsPerEm;
    const scale = size / GLYPH_EM;
    if (previous && previous.font === item.font) cursor += item.font.getKerningValue(previous.glyph, item.glyph) * em;
    if (!defs.has(item.id)) {
      const d = pathData(item.glyph.getPath(0, 0, GLYPH_EM).commands);
      defs.set(item.id, d ? `<path id="g${item.id}" d="${d}"/>` : "");
    }
    if (defs.get(item.id)) uses.push(`<use href="#g${item.id}" transform="translate(${cursor.toFixed(1)} ${y}) scale(${scale.toFixed(5)})"/>`);
    cursor += item.glyph.advanceWidth * em;
    previous = item;
  }
  return `<g fill="${fill}"${opacity < 1 ? ` fill-opacity="${opacity}"` : ""}>${uses.join("")}</g>`;
}

// ---------- Biểu tượng ----------
const siBySlug = new Map(Object.values(simpleIcons).filter((icon) => icon && icon.slug).map((icon) => [icon.slug, icon]));

// Hình nét Lucide: đọc dữ liệu nút (__iconData) của icon trong lucide-react, nạp trước khi vẽ (loadIcon).
const lucideCache = new Map();
async function loadIcon(key) {
  const [kind, name] = key.split(":");
  if (kind !== "lucide" || lucideCache.has(name)) return key;
  const { __iconData } = await import(join(ROOT, `node_modules/lucide-react/dist/esm/icons/${name}.mjs`));
  lucideCache.set(name, __iconData.node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([attr]) => attr !== "key").map(([attr, value]) => `${attr}="${value}"`).join(" ")}/>`).join(""));
  return key;
}
function lucideNode(name) {
  const markup = lucideCache.get(name);
  if (!markup) throw new Error(`lucide icon ${name} not loaded`);
  return markup;
}

const luminance = (hex) => {
  const v = Number.parseInt(hex, 16);
  return 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
};

// Logo vẽ trong ô vuông trắng: màu thương hiệu; quá sáng (vàng, xanh nhạt) hay quá tối thì dùng màu chữ để rõ trên nền trắng.
function iconMarkup(key, accent, x, y, size) {
  const [kind, name] = key.split(":");
  if (kind === "lucide") {
    return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${lucideNode(name)}</svg>`;
  }
  const icon = siBySlug.get(name);
  if (!icon) throw new Error(`simple-icons slug "${name}" not found`);
  const lum = luminance(icon.hex);
  const color = lum < 50 || lum > 185 ? "#131a2b" : `#${icon.hex}`;
  return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${icon.path}" fill="${color}"/></svg>`;
}

// ---------- Hoạ tiết nền theo chặng (nét trắng mờ, phía phải, sau ô logo) ----------
const MOTIFS = {
  code: () => {
    const rows = [[0, 300], [60, 220], [60, 260], [120, 180], [60, 240], [0, 140], [0, 280]];
    return rows.map(([indent, width], i) => `<rect x="${700 + indent}" y="${70 + i * 72}" width="${width}" height="14"/>`).join("") + `<path d="M690 560 l-30 -30 l30 -30 M1150 500 l30 30 l-30 30" fill="none" stroke-width="10"/>`;
  },
  tree: () => {
    const nodes = [[960, 70], [820, 200], [1100, 200], [740, 330], [900, 330], [1040, 330], [1160, 330], [700, 460], [800, 460], [1000, 470], [1100, 470]];
    const edges = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6], [3, 7], [3, 8], [5, 9], [5, 10]];
    return edges.map(([a, b]) => `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" fill="none"/>`).join("") + nodes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="22"/>`).join("");
  },
  rings: () => [80, 150, 220, 290, 360].map((r, i) => `<circle cx="990" cy="315" r="${r}" fill="none" ${i % 2 ? 'stroke-dasharray="6 14"' : ""}/>`).join(""),
  table: () => {
    const out = [];
    for (let r = 0; r < 8; r++) out.push(`<line x1="660" y1="${60 + r * 70}" x2="1200" y2="${60 + r * 70}" fill="none"/>`);
    for (let c = 0; c < 4; c++) out.push(`<line x1="${700 + c * 150}" y1="60" x2="${700 + c * 150}" y2="550" fill="none"/>`);
    out.push(`<rect x="700" y="60" width="500" height="70"/>`);
    return out.join("");
  },
  layers: () => [0, 1, 2, 3].map((i) => `<path d="M${960} ${120 + i * 95} l220 80 l-220 80 l-220 -80 z" fill="none"/>`).join(""),
  pipeline: () => {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const x = 640 + i * 120;
      out.push(`<rect x="${x}" y="${430}" width="80" height="80" fill="none"/>`);
      if (i < 4) out.push(`<path d="M${x + 80} 470 h40 m-12 -10 l12 10 l-12 10" fill="none"/>`);
    }
    for (let i = 0; i < 3; i++) out.push(`<rect x="${680 + i * 40}" y="${80 + i * 40}" width="440" height="220" fill="none"/>`);
    return out.join("");
  },
  // Họ Automation Test: danh sách ca kiểm thử, ô tích và một ca hỏng (flaky).
  checks: () => {
    const widths = [300, 240, 330, 200, 280, 230, 310];
    return widths
      .map((width, i) => {
        const y = 70 + i * 72;
        const mark = i === 3 ? `<path d="M712 ${y + 8} l20 20 m0 -20 l-20 20" fill="none" stroke-width="5"/>` : `<path d="M710 ${y + 18} l8 9 l16 -18" fill="none" stroke-width="5"/>`;
        return `<rect x="700" y="${y}" width="44" height="36" fill="none"/>${mark}<rect x="770" y="${y + 11}" width="${width}" height="14"/>`;
      })
      .join("");
  },
  // Họ Cloud: hai vùng sẵn sàng (AZ) nét đứt, mỗi vùng ba máy, cân bằng tải phía trên nối xuống.
  regions: () => {
    const out = [`<circle cx="935" cy="80" r="26"/>`];
    for (const ax of [660, 950]) {
      out.push(`<rect x="${ax}" y="170" width="240" height="380" fill="none" stroke-dasharray="14 12"/>`);
      for (let i = 0; i < 3; i++) out.push(`<rect x="${ax + 70}" y="${210 + i * 110}" width="100" height="70"/>`);
      out.push(`<line x1="935" y1="106" x2="${ax + 120}" y2="210" fill="none"/>`);
    }
    return out.join("");
  },
  // Họ DevOps: vòng lặp build, deploy, giám sát (hình số 8), các trạm trên vòng.
  loop: () => {
    const loop = (cx, cy, rx, ry) => `<path d="M${cx} ${cy} C${cx + rx * 0.55} ${cy - ry} ${cx + rx} ${cy - ry} ${cx + rx} ${cy} C${cx + rx} ${cy + ry} ${cx + rx * 0.55} ${cy + ry} ${cx} ${cy} C${cx - rx * 0.55} ${cy - ry} ${cx - rx} ${cy - ry} ${cx - rx} ${cy} C${cx - rx} ${cy + ry} ${cx - rx * 0.55} ${cy + ry} ${cx} ${cy} Z" fill="none"/>`;
    const stations = [[740, 315], [1180, 315], [860, 190], [1060, 440], [1060, 190], [860, 440]];
    return loop(960, 315, 220, 170) + `<g stroke-dasharray="8 14">${loop(960, 315, 260, 230)}</g>` + stations.map(([x, y]) => `<rect x="${x - 18}" y="${y - 18}" width="36" height="36"/>`).join("");
  },
  network: () => {
    const nodes = [[720, 110], [880, 70], [1080, 120], [760, 300], [980, 260], [1160, 330], [700, 500], [900, 470], [1100, 520]];
    const edges = [[0, 1], [1, 2], [0, 3], [1, 4], [2, 4], [2, 5], [3, 4], [4, 5], [3, 6], [3, 7], [4, 7], [5, 8], [7, 8], [6, 7]];
    return edges.map(([a, b]) => `<line x1="${nodes[a][0]}" y1="${nodes[a][1]}" x2="${nodes[b][0]}" y2="${nodes[b][1]}" fill="none"/>`).join("") + nodes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="16"/>`).join("");
  },
};

// Trộn hai màu hex: t là phần của màu a.
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => Number.parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => Number.parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v * t + pb[i] * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
}

// ---------- Bố cục chữ ----------
const TEXT_X = 80;
const TEXT_W = 600;
const MAIN_SIZES = [72, 64, 58, 52];

// Ưu tiên 2 dòng chữ to (≥ 58px), không được mới 3 dòng; vẫn dài thì bỏ bớt mệnh đề cuối.
function layoutMain(text) {
  for (const candidate of shortenCandidates(text)) {
    for (const [maxLines, sizes] of [[2, [72, 64, 58]], [3, MAIN_SIZES]]) {
      for (const size of sizes) {
        const lines = balanceLines(candidate, TEXT_W, maxLines, (value) => measure(value, size, 800));
        if (lines) return { lines, size };
      }
    }
  }
  return { lines: [`${text.slice(0, 20)}…`], size: 52 };
}

function layoutLine(text, size, weight, maxLines) {
  for (const candidate of shortenCandidates(text)) {
    const lines = balanceLines(candidate, TEXT_W, maxLines, (value) => measure(value, size, weight));
    if (lines) return lines;
  }
  return undefined;
}

function renderCover({ text, label, icon, theme, brand, logos = [], seed = 0 }) {
  const defs = new Map();
  // Biến thể theo slug: nền đậm thêm 0–9% (chữ trắng chỉ tương phản hơn), hoạ tiết lật / dời.
  const bg = mix(theme.bg, "#000000", 1 - ((seed >>> 2) % 4) * 0.03);
  const deep = mix(theme.bg, "#000000", 0.62);
  const parts = [];

  // Chặng / họ: ô vuông nhỏ + tên, góc trên trái.
  parts.push(`<rect x="${TEXT_X}" y="72" width="14" height="14" fill="${theme.accent ?? "#ffffff"}" fill-opacity="0.9"/>`);
  parts.push(textRun(defs, label, TEXT_X + 28, 87, 24, 600, "#ffffff", 0.82));

  const main = layoutMain(text.main);
  const lineHeight = Math.round(main.size * 1.12);
  // Dòng nhỏ trùng tên chặng ("Database" trong chặng Database) thì bỏ.
  const kicker = text.kicker && text.kicker.toLowerCase() !== label.toLowerCase() ? layoutLine(text.kicker, 32, 600, 1) : undefined;
  const sub = text.sub ? layoutLine(text.sub, 32, 600, 2) : undefined;
  const blockHeight = (kicker ? 54 : 0) + main.lines.length * lineHeight + (sub ? 22 + sub.length * 42 : 0);
  let y = Math.round(315 - blockHeight / 2 + 10);
  if (kicker) {
    parts.push(textRun(defs, kicker[0], TEXT_X, y + 32, 32, 600, "#ffffff", 0.8));
    y += 54;
  }
  for (const line of main.lines) {
    parts.push(textRun(defs, line, TEXT_X, y + Math.round(main.size * 0.9), main.size, 800, "#ffffff"));
    y += lineHeight;
  }
  if (sub) {
    y += 22;
    for (const line of sub) {
      parts.push(textRun(defs, line, TEXT_X, y + 32, 32, 600, "#ffffff", 0.8));
      y += 42;
    }
  }

  // Thương hiệu, góc dưới trái.
  parts.push(`<rect x="${TEXT_X}" y="530" width="28" height="28" fill="#ffffff"/><g transform="translate(${TEXT_X} 530) scale(1.1667)" fill="${theme.bg}">${LOGO_PATHS.map((d) => `<path d="${d}"/>`).join("")}</g>`);
  parts.push(textRun(defs, brand, TEXT_X + 42, 552, 22, 800, "#ffffff", 0.9));

  // Ô logo: vuông trắng, bóng cứng lệch 14px (không bóng mờ).
  const tile = 300;
  const tx = 828;
  // Có logo phụ thì ô chính nhích lên, các ô nhỏ (100px) xếp dưới, căn phải với ô chính.
  const ty = logos.length ? 120 : 165;
  const shadow = theme.accent ? `fill="${theme.accent}" fill-opacity="0.85"` : `fill="${deep}" fill-opacity="0.55"`;
  let tileParts = `<rect x="${tx + 14}" y="${ty + 14}" width="${tile}" height="${tile}" ${shadow}/><rect x="${tx}" y="${ty}" width="${tile}" height="${tile}" fill="#ffffff"/>${iconMarkup(icon, theme.bg, tx + 60, ty + 60, tile - 120)}`;
  const chip = 100;
  logos.forEach((logo, i) => {
    const cx = tx + tile - chip - i * (chip + 18);
    const cy = ty + tile + 28;
    tileParts += `<rect x="${cx + 8}" y="${cy + 8}" width="${chip}" height="${chip}" ${shadow}/><rect x="${cx}" y="${cy}" width="${chip}" height="${chip}" fill="#ffffff"/>${iconMarkup(logo, theme.bg, cx + 20, cy + 20, chip - 40)}`;
  });

  const glyphDefs = [...defs.values()].filter(Boolean).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${glyphDefs}${DOTS}</defs>${background({ ...theme, bg }, seed % 4)}${tileParts}${parts.join("")}</svg>`;
}

// Nền bìa: màu chặng + lưới chấm + hoạ tiết nét trắng mờ (nửa phải). Bìa bài viết và nền bìa thẻ nhóm Phỏng vấn dùng chung.
const DOTS = `<pattern id="d" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#ffffff" fill-opacity="0.09"/></pattern>`;
// variant 0 nguyên bản, 1 lật dọc, 2 dời trái-xuống, 3 lật + dời phải-lên (hoạ tiết vẫn ở nửa phải).
const VARIANTS = ["", "matrix(1 0 0 -1 0 630)", "translate(-40 26)", "matrix(1 0 0 -1 34 606)"];
function background(theme, variant = 0) {
  const stroke = theme.accent ? `stroke="${theme.accent}" stroke-opacity="0.3" fill="${theme.accent}" fill-opacity="0.1"` : `stroke="#ffffff" stroke-opacity="0.13" fill="#ffffff" fill-opacity="0.07"`;
  // Dấu tích lật ngược thành dấu mũ: hoạ tiết checks chỉ dời, không lật.
  const chosen = theme.motif === "checks" ? ["", "translate(-30 20)", "translate(-40 26)", "translate(24 -18)"][variant] : VARIANTS[variant];
  const transform = chosen ? ` transform="${chosen}"` : "";
  return `<rect width="${W}" height="${H}" fill="${theme.bg}"/><rect width="${W}" height="${H}" fill="url(#d)"/><g ${stroke} stroke-width="3"${transform}>${MOTIFS[theme.motif]()}</g>`;
}

// Nền không chữ, không ô logo (public/covers/backdrops/<chặng>.svg): bìa thẻ nhóm trang Phỏng vấn đặt ô logo HTML lên trên
// (group-visual.ts groupBackdropSrc). Thẻ thấp và rộng (~3:1) nên cắt dải giữa; nét 3px ở tỉ lệ ~0.35 còn ~1px như bìa ở card.
function renderBackdrop(theme) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMaxYMid slice"><defs>${DOTS}</defs>${background(theme)}</svg>`;
}

// ---------- Dữ liệu ----------
const stageByPost = new Map();
for (const stage of stages) for (const node of stage.nodes) for (const slug of node.posts) if (!stageByPost.has(slug)) stageByPost.set(slug, stage);
const stageLabel = (stage, locale) => (stage ? stage.title[locale].replace(/^\d+\.\s*/, "") : locale === "vi" ? "Bài viết" : "Article");
// Khu vực có bìa riêng (AREA_THEMES) thì dòng nhỏ là tên khu vực thay cho tên chặng; bài ngoài lộ trình lấy tên họ chủ đề.
const coverLabel = (stage, area, family, locale) => (area && AREA_THEMES[area] && areaNames[area] ? areaNames[area][locale] : !stage && family ? family.label[locale] : stageLabel(stage, locale));

function readPosts(locale) {
  const dir = join(CONTENT, locale);
  return readdirSync(dir)
    .filter((file) => /^[^_].*\.mdx?$/.test(file))
    .map((file) => ({ slug: file.replace(/\.mdx?$/, ""), data: matter(readFileSync(join(dir, file), "utf8")).data }))
    .filter((post) => !post.data.draft);
}

const overrideFor = (slug) => ["webp", "png", "jpg"].map((ext) => `${slug}.${ext}`).find((file) => existsSync(join(PUBLIC, "covers", file)));

async function write(svg, svgPath, pngPath) {
  mkdirSync(dirname(svgPath), { recursive: true });
  writeFileSync(svgPath, svg);
  if (pngPath) {
    mkdirSync(dirname(pngPath), { recursive: true });
    await sharp(Buffer.from(svg)).png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 }).toFile(pngPath);
  }
}

const overrides = {};
let count = 0;
let svgBytes = 0;
let pngBytes = 0;
for (const locale of LOCALES) {
  const posts = readPosts(locale);
  const shared = sharedHeads(posts.map((post) => String(post.data.title)));
  for (const post of posts) {
    const override = overrideFor(post.slug);
    if (override) overrides[post.slug] = `/covers/${override}`;
    if (only && only !== post.slug) continue;
    const stage = stageByPost.get(post.slug);
    const svgPath = join(PUBLIC, "covers/posts", locale, `${post.slug}.svg`);
    const pngPath = join(PUBLIC, "covers/og", locale, `${post.slug}.png`);
    if (override) {
      mkdirSync(dirname(pngPath), { recursive: true });
      await sharp(join(PUBLIC, "covers", override)).resize(W, H, { fit: "cover" }).png({ compressionLevel: 9 }).toFile(pngPath);
    } else {
      const spec = resolvePostCover({ slug: post.slug, tags: post.data.tags, stageId: stage?.id, area: post.data.area, coverIcon: post.data.coverIcon });
      const svg = renderCover({
        text: coverText(String(post.data.title), shared),
        label: coverLabel(stage, post.data.area, spec.family, locale),
        icon: await loadIcon(spec.icon),
        theme: spec.theme,
        brand: BRAND[locale],
        logos: spec.logos,
        seed: spec.seed,
      });
      await write(svg, svgPath, pngPath);
      svgBytes += statSync(svgPath).size;
    }
    pngBytes += statSync(pngPath).size;
    count++;
  }
  if (!only) {
    for (const stage of stages) {
      const svg = renderCover({ text: { main: stage.title[locale].replace(/^\d+\.\s*/, ""), sub: stage.goal[locale] }, label: locale === "vi" ? `Chặng ${stages.indexOf(stage) + 1}` : `Stage ${stages.indexOf(stage) + 1}`, icon: await loadIcon(stageCoverIcon(stage.id)), theme: coverTheme(stage.id), brand: BRAND[locale] });
      await write(svg, join(PUBLIC, "covers/stages", locale, `${stage.id}.svg`));
    }
    const site = SITE_COVER[locale];
    const siteSvg = renderCover({ text: { main: site.main, sub: site.sub }, label: site.label, icon: await loadIcon("lucide:book-open"), theme: coverTheme(undefined), brand: BRAND[locale] });
    const sitePng = join(PUBLIC, "covers/og", locale, "_site.png");
    mkdirSync(dirname(sitePng), { recursive: true });
    await sharp(Buffer.from(siteSvg)).png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 }).toFile(sitePng);
  }
}
if (!only) {
  for (const id of [...Object.keys(STAGE_THEMES), "default"]) await write(renderBackdrop(coverTheme(id === "default" ? undefined : id)), join(PUBLIC, "covers/backdrops", `${id}.svg`));
}
if (!only) writeFileSync(join(ROOT, "src/features/posts/cover-overrides.json"), `${JSON.stringify(overrides, null, 2)}\n`);
console.log(`${count} covers, SVG ${Math.round(svgBytes / 1024)} KB, PNG ${Math.round(pngBytes / 1024)} KB, ${Object.keys(overrides).length} overrides`);
