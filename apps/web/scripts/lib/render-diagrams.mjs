// Vẽ sơ đồ Mermaid thành SVG tĩnh trong một trang Chromium (Playwright). Dùng chung cho scripts/build-diagrams.mjs (nội dung
// trong repo) và scripts/upload-course.mjs (chương khoá học, không nằm trong repo). Cách vẽ và lý do: xem build-diagrams.mjs.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { withIcons } from "../../src/features/posts/diagram-icons.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

// ---------- Màu: bảng sáng của site; mỗi màu thành biến CSS để prose.css đổi khi nền tối ----------
// Thứ tự quan trọng khi thay (màu dài trước). Biến nào không có trong prose.css thì giữ màu sáng làm mặc định.
const THEME = {
  background: "transparent",
  primaryColor: "#eaf0fd",
  primaryTextColor: "#131a2b",
  primaryBorderColor: "#1e40af",
  lineColor: "#576074",
  secondaryColor: "#f1f3f6",
  tertiaryColor: "#ffffff",
  clusterBkg: "#fafbfc",
  clusterBorder: "#cdd2dc",
  titleColor: "#131a2b",
  textColor: "#131a2b",
  nodeTextColor: "#131a2b",
  // Ô ghi chú (sequence) và nhãn trên mũi tên: đặt rõ để không phải đoán màu Mermaid tự suy ra.
  noteBkgColor: "#fff8e1",
  noteBorderColor: "#cdd2dc",
  noteTextColor: "#131a2b",
  edgeLabelBackground: "#ffffff",
  actorBkg: "#eaf0fd",
  actorBorder: "#1e40af",
  actorTextColor: "#131a2b",
  signalColor: "#576074",
  signalTextColor: "#131a2b",
  labelBoxBkgColor: "#eaf0fd",
  labelBoxBorderColor: "#1e40af",
  labelTextColor: "#131a2b",
  loopTextColor: "#131a2b",
  fontSize: "15px",
};
const COLOR_VARS = {
  "#eaf0fd": "--dg-node",
  "#131a2b": "--dg-text",
  "#1e40af": "--dg-border",
  "#576074": "--dg-line",
  "#f1f3f6": "--dg-secondary",
  "#ffffff": "--dg-surface",
  "#fafbfc": "--dg-cluster",
  "#cdd2dc": "--dg-cluster-border",
  "#fff8e1": "--dg-note",
};
const FONT_STACK = "Inter";

const MERMAID_CONFIG = {
  startOnLoad: false,
  theme: "base",
  securityLevel: "strict",
  // "classic": nét phẳng, góc vuông, không bóng (DESIGN.md: một mặt phẳng, không bóng trong trang). Mermaid 12 mặc định "neo".
  look: "classic",
  fontFamily: FONT_STACK,
  htmlLabels: false,
  markdownAutoWrap: true,
  themeVariables: { ...THEME, fontFamily: FONT_STACK },
  // Mermaid 12 đặt theme "redux-color" và look "neo" riêng cho từng loại sơ đồ; ghi đè để mọi loại theo bảng màu trên.
  ...Object.fromEntries(["flowchart", "sequence", "class", "state", "er", "mindmap", "gitGraph", "requirement", "journey", "timeline"].map((type) => [type, { useMaxWidth: false, theme: "base", look: "classic" }])),
  flowchart: { useMaxWidth: false, theme: "base", look: "classic", curve: "linear", htmlLabels: false, wrappingWidth: 200, padding: 12 },
  sequence: { useMaxWidth: false, theme: "base", look: "classic", wrap: true, width: 160 },
  class: { useMaxWidth: false, theme: "base", look: "classic", htmlLabels: false },
};

// ---------- 2. Vẽ trong một trang Chromium ----------
function fontFaceCss() {
  const dir = join(ROOT, "node_modules/@fontsource/inter");
  return [400, 500, 600, 700]
    .map((weight) =>
      readFileSync(join(dir, `${weight}.css`), "utf8")
        .replace(/, url\([^)]+\.woff\) format\('woff'\)/g, "")
        .replace(/url\(\.\/files\/([^)]+\.woff2)\)/g, (_, name) => `url(data:font/woff2;base64,${readFileSync(join(dir, "files", name)).toString("base64")})`),
    )
    .join("\n");
}

// entries: [{ key, source }] → [{ key, svg, overflow, checked } | { key, error }], svg chưa dọn (cleanSvg).
export async function renderDiagrams(entries) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fontFaceCss()} body{margin:0;font-family:Inter;font-size:16px} #stage{position:absolute;left:0;top:0}</style></head><body><div id="stage"></div></body></html>`);
  await page.addScriptTag({ path: join(ROOT, "node_modules/mermaid/dist/mermaid.min.js") });
  // Nạp đủ bốn độ đậm và bộ chữ tiếng Việt trước khi Mermaid đo chữ.
  await page.evaluate(async () => {
    const sample = "Aa Ăă Ââ Đđ Êê Ôô Ơơ Ưư ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ →";
    await Promise.all([400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 16px Inter`, sample)));
    await document.fonts.ready;
  });
  // Logo công nghệ (Iconify logos) và icon nét mảnh (lucide) cho ô có icon: xem diagram-icons.ts.
  const packs = ["logos", "lucide"].map((name) => ({ name, icons: JSON.parse(readFileSync(join(ROOT, `node_modules/@iconify-json/${name}/icons.json`), "utf8")) }));
  await page.evaluate((list) => window.mermaid.registerIconPacks(list), packs);
  await page.evaluate((config) => window.mermaid.initialize(config), MERMAID_CONFIG);

  const results = [];
  const BATCH = 40;
  for (let start = 0; start < entries.length; start += BATCH) {
    const batch = entries.slice(start, start + BATCH).map(({ key, source }) => ({ key, source: withIcons(source), plain: source }));
    results.push(...(await page.evaluate(renderBatch, batch)));
    process.stdout.write(`\r  rendered ${Math.min(start + BATCH, entries.length)}/${entries.length}`);
  }
  process.stdout.write("\n");
  await browser.close();
  return results;
}

// Chạy trong trang: vẽ, gắn vào DOM để đo, trả về SVG và danh sách nhãn tràn.
async function renderBatch(batch) {
  const stage = document.getElementById("stage");
  const out = [];
  for (const { key, source, plain } of batch) {
    const id = `dg-${key}`;
    try {
      // Bản có icon lỗi cú pháp (ô lạ) thì vẽ bản gốc, không để mất sơ đồ.
      const { svg } = await window.mermaid.render(id, source).catch(() => {
        document.getElementById(`d${id}`)?.remove();
        return window.mermaid.render(id, plain);
      });
      stage.innerHTML = svg;
      const root = stage.querySelector("svg");
      out.push({ key, svg: root.outerHTML, ...auditOverflow(root) });
    } catch (error) {
      out.push({ key, error: String(error?.message ?? error) });
    } finally {
      stage.innerHTML = "";
      document.getElementById(`d${id}`)?.remove();
    }
  }
  return out;

  // Mỗi <text> tìm hình nhỏ nhất (rect/polygon/circle/ellipse/path có tô nền) chứa tâm của nó; chữ nằm ngoài hình đó
  // quá 2px theo chiều ngang là tràn. Chữ không nằm trong hình nào (nhãn mũi tên không nền, tiêu đề) thì bỏ qua.
  function auditOverflow(svg) {
    const shapes = [...svg.querySelectorAll("rect, polygon, circle, ellipse, path")]
      .filter((shape) => {
        const style = getComputedStyle(shape);
        if (style.fill === "none" || style.fillOpacity === "0" || style.display === "none" || style.visibility === "hidden") return false;
        if (shape.closest("marker, defs")) return false;
        return true;
      })
      .map((shape) => ({ shape, box: shape.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && box.height > 0);
    const found = [];
    let checked = 0;
    for (const text of svg.querySelectorAll("text")) {
      const content = text.textContent.trim();
      if (!content) continue;
      const box = text.getBoundingClientRect();
      if (box.width === 0) continue;
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      let best;
      for (const item of shapes) {
        const { box: s } = item;
        if (cx < s.left || cx > s.right || cy < s.top || cy > s.bottom) continue;
        if (!best || s.width * s.height < best.box.width * best.box.height) best = item;
      }
      if (!best) continue;
      checked++;
      const over = Math.max(best.box.left - box.left, box.right - best.box.right);
      if (over > 2) found.push({ text: content.slice(0, 80), over: Math.round(over * 10) / 10, textWidth: Math.round(box.width), shapeWidth: Math.round(best.box.width) });
    }
    return { overflow: found, checked };
  }
}

// ---------- 3. Làm sạch SVG ----------
const escapeAttr = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function diagramLabel(source, svg) {
  const title = source.match(/^\s*(?:accTitle\s*:|title\s*:?)\s*(.+)$/m)?.[1];
  if (title) return title.trim();
  const texts = [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => match[1].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const label = [...new Set(texts)].slice(0, 4).join(", ");
  return label.length > 140 ? `${label.slice(0, 137)}…` : label || "Diagram";
}

export function cleanSvg(key, source, svg) {
  const prefix = `dg-${key}`;
  let out = svg;
  // Kích thước cố định ra ngoài, giữ viewBox; CSS (prose.css) quyết định độ rộng.
  out = out.replace(/^<svg\b[^>]*>/, (tag) => {
    const viewBox = tag.match(/viewBox="([^"]+)"/)?.[1];
    const [, , width] = (viewBox ?? "0 0 0 0").split(/\s+/).map(Number);
    const kept = tag
      .replace(/\s(width|height|style)="[^"]*"/g, "")
      .replace(/\saria-(labelledby|describedby)="[^"]*"/g, "")
      .replace(/\srole="[^"]*"/g, "");
    return kept.replace(/^<svg\b/, `<svg role="img" aria-label="${escapeAttr(diagramLabel(source, svg))}" style="--dg-w:${Math.ceil(width)}px"`);
  });
  // id chưa có tiền tố của sơ đồ thì thêm, kể cả chỗ tham chiếu (#id, url(#id), href).
  const ids = [...out.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]).filter((id) => id !== prefix && !id.startsWith(`${prefix}-`) && !id.startsWith(`${prefix}_`));
  for (const id of [...new Set(ids)].sort((a, b) => b.length - a.length)) {
    const safe = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const next = `${prefix}-${id}`;
    out = out
      .replace(new RegExp(`(\\sid=")${safe}(")`, "g"), `$1${next}$2`)
      .replace(new RegExp(`(url\\(#)${safe}(\\))`, "g"), `$1${next}$2`)
      .replace(new RegExp(`((?:xlink:)?href="#)${safe}(")`, "g"), `$1${next}$2`);
  }
  // Mermaid (mindmap) có khi gắn cùng một id cho hai phần tử; lần thứ hai trở đi thêm hậu tố, tham chiếu vẫn trỏ lần đầu.
  const seen = new Map();
  out = out.replace(/(\sid=")([^"]+)(")/g, (match, start, id, end) => {
    const count = seen.get(id) ?? 0;
    seen.set(id, count + 1);
    return count ? `${start}${id}-${count + 1}${end}` : match;
  });
  // Màu sáng → biến CSS có màu sáng làm mặc định.
  out = out.replace(/#[0-9a-fA-F]{6}\b/g, (hex) => (COLOR_VARS[hex.toLowerCase()] ? `var(${COLOR_VARS[hex.toLowerCase()]},${hex.toLowerCase()})` : hex));
  // Chữ: Inter trước (cùng font đã dùng để đo khi vẽ; next/font đăng ký họ "Inter"), rồi font của site, rồi sans-serif.
  // Thuộc tính trình bày SVG không nhận var(), nên chỉ ghi tên font.
  out = out.replace(/font-family:\s*"?Inter"?;?/g, "font-family:Inter,var(--font-app),sans-serif;").replace(/font-family="Inter"/g, 'font-family="Inter, sans-serif"');
  // Bớt dung lượng: toạ độ làm tròn 2 chữ số, bỏ thuộc tính chỉ Mermaid dùng lúc vẽ.
  out = out.replace(/\s(d|points|transform|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|viewBox|style)="([^"]*)"/g, (_, name, value) => ` ${name}="${value.replace(/-?\d+\.\d{3,}(?:e-?\d+)?/g, (number) => String(Math.round(Number(number) * 100) / 100))}"`);
  out = out.replace(/\sdata-(points|et|edge|id|from|to)="[^"]*"/g, "");
  // Thẻ chú thích Mermaid để trống và dòng trống vô ích.
  out = out.replace(/<title[^>]*><\/title>|<desc[^>]*><\/desc>/g, "");
  return `${out}\n`;
}
