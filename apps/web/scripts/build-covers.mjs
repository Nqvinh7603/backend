// Vẽ ảnh bìa bài viết: mỗi họ chủ đề một tấm (logo công nghệ lớn + một sơ đồ nhỏ của khái niệm), hai bản sáng/tối.
// Chạy: node scripts/build-covers.mjs  → public/covers/families/<họ>.webp và <họ>-dark.webp (1200×600).
// Logo lấy từ Simple Icons (CC0); "java" không có trong bộ (thương hiệu Oracle) nên vẽ tách cà phê bằng nét.
// Bố cục góc vuông, kẻ tóc, lưới bản vẽ: cùng ngôn ngữ với giao diện. Mọi thứ quan trọng nằm trong vùng 16:9 ở giữa
// (x 66…1134) vì card cắt ảnh 2:1 thành 16:9.
import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as icons from "simple-icons";

const W = 1200;
const H = 600;
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "covers", "families");

const JAVA_CUP = `<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></g>`;

const logo = (key) => {
  const map = {
    java: { svg: JAVA_CUP, hex: "E76F00" },
    openjdk: icons.siOpenjdk, leetcode: icons.siLeetcode, postgresql: icons.siPostgresql, mysql: icons.siMysql, redis: icons.siRedis,
    kafka: icons.siApachekafka, rabbitmq: icons.siRabbitmq, elasticsearch: icons.siElasticsearch, kubernetes: icons.siKubernetes,
    docker: icons.siDocker, githubactions: icons.siGithubactions, nginx: icons.siNginx, prometheus: icons.siPrometheus,
    opentelemetry: icons.siOpentelemetry, jwt: icons.siJsonwebtokens, owasp: icons.siOwasp, springboot: icons.siSpringboot,
    spring: icons.siSpring, hibernate: icons.siHibernate, mongodb: icons.siMongodb, junit: icons.siJunit5, git: icons.siGit,
    github: icons.siGithub, linux: icons.siLinux, maven: icons.siApachemaven,
  };
  const icon = map[key];
  if (!icon) throw new Error(`no logo ${key}`);
  return icon.path ? { svg: `<path d="${icon.path}" fill="currentColor"/>`, hex: icon.hex } : icon;
};

const luminance = (hex) => {
  const v = Number.parseInt(hex, 16);
  return 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
};

// Sơ đồ: hộp, mũi tên, chữ. Toạ độ tuyệt đối trên khung 1200×600, vùng sơ đồ x 600…1120.
const box = (x, y, w, h, label, hi = false, sub = "") => ({ t: "box", x, y, w, h, label, hi, sub });
const arrow = (x1, y1, x2, y2, opts = {}) => ({ t: "arrow", x1, y1, x2, y2, ...opts });
const text = (x, y, value, opts = {}) => ({ t: "text", x, y, value, ...opts });
const dot = (x, y, r = 9, hi = false) => ({ t: "dot", x, y, r, hi });
const line = (points, opts = {}) => ({ t: "line", points, ...opts });

const families = {
  java: { hue: "#e76f00", logos: ["java", "openjdk"], art: [box(640, 150, 200, 96, "class Order"), arrow(840, 198, 920, 150), arrow(840, 198, 920, 300), box(920, 112, 190, 76, "order1", true, "new Order()"), box(920, 262, 190, 76, "order2", false, "new Order()"), text(640, 430, "{ }", { size: 72, hi: true }), text(790, 418, "javac → java", { size: 22 })] },
  dsa: { hue: "#0d9488", logos: ["leetcode", "java"], art: [...tree()] },
  jvm: { hue: "#2563eb", logos: ["openjdk", "java"], art: [text(640, 150, "heap", { size: 22 }), box(640, 170, 150, 110, "Eden", true), box(790, 170, 70, 110, "S0"), box(860, 170, 70, 110, "S1"), box(930, 170, 180, 110, "Old"), arrow(715, 300, 715, 360, { hi: true }), text(735, 350, "minor GC", { size: 20 }), box(640, 380, 220, 70, "Metaspace"), box(890, 380, 220, 70, "Stack ×N")] },
  postgres: { hue: "#336791", logos: ["postgresql"], art: [box(800, 110, 160, 64, "root"), arrow(840, 174, 700, 240), arrow(880, 174, 880, 240, { hi: true }), arrow(920, 174, 1060, 240), box(630, 240, 140, 60, "1–40"), box(810, 240, 140, 60, "41–80", true), box(990, 240, 120, 60, "81–"), arrow(880, 300, 880, 360, { hi: true }), ...rows(630, 360, 480, 4, 1)] },
  mysql: { hue: "#00758f", logos: ["mysql"], art: [...rows(640, 140, 470, 6, 3, ["id", "user_id", "amount"]), text(640, 470, "PRIMARY KEY (id)", { size: 20 })] },
  redis: { hue: "#dc382d", logos: ["redis"], art: [box(630, 230, 130, 80, "app"), arrow(760, 250, 880, 170, { hi: true }), text(770, 190, "hit 2 ms", { size: 18 }), box(880, 130, 220, 80, "cache", true, "TTL 60s"), arrow(760, 290, 880, 380, { dash: true }), text(770, 370, "miss", { size: 18 }), box(880, 350, 220, 80, "database")] },
  kafka: { hue: "#0f766e", logos: ["kafka"], art: [box(630, 230, 120, 80, "producer"), arrow(750, 270, 820, 270, { hi: true }), box(820, 140, 160, 260, "", false), text(840, 170, "topic", { size: 18 }), box(840, 190, 120, 50, "P0", true), box(840, 260, 120, 50, "P1"), box(840, 330, 120, 50, "P2"), arrow(980, 215, 1030, 215), arrow(980, 355, 1030, 355), box(1030, 180, 90, 70, "C1"), box(1030, 320, 90, 70, "C2")] },
  rabbitmq: { hue: "#e8590c", logos: ["rabbitmq"], art: [box(630, 230, 120, 80, "publish"), arrow(750, 270, 830, 270, { hi: true }), { t: "diamond", x: 890, y: 270, r: 60, label: "exchange" }, arrow(950, 250, 1010, 170), arrow(950, 290, 1010, 370), box(1010, 130, 110, 80, "queue", true), box(1010, 330, 110, 80, "queue")] },
  elasticsearch: { hue: "#0077cc", logos: ["elasticsearch"], art: [text(640, 150, "inverted index", { size: 22 }), ...indexRows()] },
  kubernetes: { hue: "#326ce5", logos: ["kubernetes", "docker"], art: [box(640, 120, 470, 330, ""), text(660, 150, "node", { size: 18 }), box(670, 180, 130, 100, "pod", true), box(820, 180, 130, 100, "pod"), box(970, 180, 120, 100, "pod"), box(740, 340, 280, 70, "Service", false, "ClusterIP"), arrow(880, 340, 735, 280), arrow(880, 340, 885, 280), arrow(880, 340, 1030, 280)] },
  docker: { hue: "#2496ed", logos: ["docker"], art: [text(640, 140, "image", { size: 22 }), box(640, 160, 260, 56, "app.jar"), box(640, 216, 260, 56, "deps"), box(640, 272, 260, 56, "JRE 21"), box(640, 328, 260, 56, "base OS"), arrow(900, 270, 980, 270, { hi: true }), box(980, 210, 140, 120, "container", true, ":8080")] },
  cicd: { hue: "#2088ff", logos: ["githubactions", "docker"], art: [...pipeline()] },
  nginx: { hue: "#009639", logos: ["nginx"], art: [box(630, 240, 110, 70, "client"), arrow(740, 275, 810, 275, { hi: true }), box(810, 220, 130, 110, "nginx", true, "proxy"), arrow(940, 250, 1010, 170), arrow(940, 300, 1010, 380), box(1010, 130, 110, 80, "app 1"), box(1010, 340, 110, 80, "app 2")] },
  observability: { hue: "#e6522c", logos: ["prometheus", "opentelemetry"], art: [line([[640, 260], [700, 230], [760, 245], [820, 170], [880, 200], [940, 150], [1000, 190], [1110, 120]], { hi: true }), line([[640, 270], [1110, 270]]), ...spans()] },
  security: { hue: "#be123c", logos: ["jwt", "owasp"], art: [text(640, 160, "Authorization: Bearer", { size: 20 }), box(640, 180, 140, 70, "header"), box(780, 180, 160, 70, "payload", true), box(940, 180, 170, 70, "signature"), arrow(875, 250, 875, 330, { hi: true }), box(780, 330, 200, 90, "API", false, "verify + scope"), { t: "lock", x: 1010, y: 352 }] },
  spring: { hue: "#6db33f", logos: ["springboot", "spring"], art: [box(700, 120, 360, 76, "@RestController"), arrow(880, 196, 880, 236, { hi: true }), box(700, 236, 360, 76, "@Service", true, "@Transactional"), arrow(880, 312, 880, 352, { hi: true }), box(700, 352, 360, 76, "Repository")] },
  hibernate: { hue: "#59666c", logos: ["hibernate", "postgresql"], art: [box(640, 160, 200, 210, "", false), text(660, 195, "@Entity", { size: 20, hi: true }), text(660, 240, "id", { size: 20 }), text(660, 280, "name", { size: 20 }), text(660, 320, "orders", { size: 20 }), arrow(840, 235, 930, 235), arrow(840, 275, 930, 275), arrow(840, 315, 930, 315, { dash: true }), ...rows(930, 160, 190, 4, 1, ["users"])] },
  mongodb: { hue: "#47a248", logos: ["mongodb"], art: [box(650, 130, 440, 320, ""), text(675, 180, "{", { size: 30, hi: true }), text(705, 220, "_id: ObjectId", { size: 20 }), text(705, 260, "user: \"vinh\"", { size: 20 }), text(705, 300, "items: [", { size: 20 }), box(740, 315, 150, 46, "{ sku }", true), box(900, 315, 150, 46, "{ sku }"), text(705, 395, "]", { size: 20 }), text(675, 430, "}", { size: 30, hi: true })] },
  testing: { hue: "#25a162", logos: ["junit"], art: [...gwt()] },
  git: { hue: "#f05032", logos: ["git", "github"], art: [...branches()] },
  linux: { hue: "#ca8a04", logos: ["linux"], art: [box(640, 120, 470, 80, "process", false, "JVM"), box(640, 200, 156, 70, "thread"), box(797, 200, 156, 70, "thread", true), box(954, 200, 156, 70, "thread"), arrow(875, 270, 875, 330, { hi: true }), text(895, 312, "syscall", { size: 18 }), box(640, 330, 470, 80, "kernel", false, "epoll · page cache")] },
  maven: { hue: "#c71a36", logos: ["maven", "java"], art: [box(810, 120, 160, 64, "app"), arrow(850, 184, 720, 260), arrow(930, 184, 1050, 260), box(640, 260, 160, 64, "spring-web", true), box(980, 260, 140, 64, "jackson"), arrow(720, 324, 720, 380), box(640, 380, 160, 64, "tomcat")] },
  "system-design": { hue: "#1e40af", logos: ["nginx", "redis", "kafka"], art: [box(630, 240, 100, 70, "LB", true), arrow(730, 260, 800, 160), arrow(730, 275, 800, 275), arrow(730, 290, 800, 390), box(800, 125, 120, 70, "svc"), box(800, 240, 120, 70, "svc"), box(800, 355, 120, 70, "svc"), arrow(920, 275, 990, 200), arrow(920, 275, 990, 350), box(990, 160, 130, 80, "shard 1"), box(990, 310, 130, 80, "shard 2")] },
  senior: { hue: "#b45309", logos: ["git", "github"], art: [box(640, 150, 150, 190, "", false), text(660, 185, "RFC", { size: 22, hi: true }), line([[660, 220], [770, 220]]), line([[660, 250], [750, 250]]), line([[660, 280], [770, 280]]), line([[660, 310], [730, 310]]), arrow(790, 245, 860, 245, { hi: true }), box(860, 200, 120, 90, "review"), arrow(980, 245, 1040, 245, { hi: true }), box(1040, 200, 80, 90, "✓", true), text(640, 420, "trade-off · owner · rollout", { size: 20 })] },
};

function tree() {
  const nodes = [[880, 130, true], [770, 230, true], [990, 230], [700, 330], [830, 330, true], [940, 330], [1060, 330], [790, 430, true], [870, 430]];
  const edges = [[0, 1, true], [0, 2], [1, 3], [1, 4, true], [2, 5], [2, 6], [4, 7, true], [4, 8]];
  return [...edges.map(([a, b, hi]) => arrow(nodes[a][0], nodes[a][1], nodes[b][0], nodes[b][1], { hi, head: false })), ...nodes.map(([x, y, hi]) => dot(x, y, 22, hi))];
}
function rows(x, y, w, count, hiRow, heads) {
  const out = [];
  const rh = 46;
  if (heads) out.push(box(x, y, w, rh, heads.join("   ")));
  const start = heads ? y + rh : y;
  for (let i = 0; i < count; i++) out.push(box(x, start + i * rh, w, rh, "", i === hiRow));
  return out;
}
function indexRows() {
  const data = [["kafka", "1, 4, 7"], ["redis", "2, 4"], ["index", "3, 5, 6, 9"], ["lock", "8"]];
  return data.flatMap(([term, ids], i) => [box(640, 170 + i * 66, 180, 56, term, i === 2), arrow(820, 198 + i * 66, 890, 198 + i * 66, { hi: i === 2 }), box(890, 170 + i * 66, 220, 56, ids)]);
}
function pipeline() {
  const steps = ["build", "test", "image", "deploy"];
  return steps.flatMap((name, i) => [box(630 + i * 125, 230, 105, 90, name, i === 3), ...(i < 3 ? [arrow(735 + i * 125, 275, 755 + i * 125, 275, { hi: true })] : [])]).concat([dot(683, 370, 9, true), dot(808, 370, 9, true), dot(933, 370, 9, true), dot(1058, 370, 9)]);
}
function spans() {
  const list = [[640, 470, "GET /orders"], [680, 300, "order-svc"], [720, 120, "redis"], [860, 180, "postgres", true]];
  return list.map(([x, w, label, hi], i) => box(x, 320 + i * 40, w, 30, label, hi));
}
function gwt() {
  return ["Given 100 ₫", "When transfer 30", "Then balance 70"].flatMap((label, i) => [box(660, 150 + i * 100, 360, 72, label, i === 2), { t: "check", x: 1060, y: 186 + i * 100 }]);
}
function branches() {
  const main = [[640, 300], [740, 300], [840, 300], [960, 300], [1100, 300]];
  return [line(main), line([[740, 300], [790, 190], [900, 190], [960, 300]], { hi: true }), ...main.map(([x, y], i) => dot(x, y, 16, i === 3)), dot(790, 190, 16, true), dot(900, 190, 16, true), text(800, 160, "feature", { size: 20, hi: true }), text(640, 360, "main", { size: 20 })];
}

function render(name, family, isDark) {
  const ink = isDark ? "#e6eaf3" : "#131a2b";
  const paper = isDark ? mix(family.hue, "#0b0f19", 0.14) : mix(family.hue, "#ffffff", 0.08);
  const surface = isDark ? "#10151f" : "#ffffff";
  const lineColor = isDark ? "rgba(230,234,243,0.55)" : "rgba(19,26,43,0.55)";
  const hi = isDark ? mix(family.hue, "#ffffff", 0.75) : family.hue;
  const muted = isDark ? "rgba(230,234,243,0.62)" : "rgba(19,26,43,0.6)";
  const grid = isDark ? "rgba(230,234,243,0.05)" : "rgba(19,26,43,0.05)";
  const gridMajor = isDark ? "rgba(230,234,243,0.09)" : "rgba(19,26,43,0.08)";
  const font = "Menlo, 'SF Mono', monospace";

  const gridLines = [];
  for (let x = 0; x <= W; x += 40) gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${x % 200 === 0 ? gridMajor : grid}"/>`);
  for (let y = 0; y <= H; y += 40) gridLines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${y % 200 === 0 ? gridMajor : grid}"/>`);

  // Logo: ô chính 220px, ô phụ 120px xếp theo lưới, không xoay.
  const tiles = family.logos.map((key, index) => {
    const icon = logo(key);
    const color = luminance(icon.hex) < 60 ? ink : `#${icon.hex}`;
    const size = index === 0 ? 220 : 120;
    const x = index === 0 ? 120 : 340 + (index - 1) * 120;
    const y = index === 0 ? 190 : 290;
    const pad = size * 0.2;
    return `<g><rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${surface}" stroke="${lineColor}" stroke-opacity="0.45"/><svg x="${x + pad}" y="${y + pad}" width="${size - pad * 2}" height="${size - pad * 2}" viewBox="0 0 24 24" style="color:${color}" color="${color}">${icon.svg.replace(/currentColor/g, color)}</svg></g>`;
  });

  const parts = family.art.map((item) => {
    const stroke = item.hi ? hi : lineColor;
    switch (item.t) {
      case "box":
        return `<rect x="${item.x}" y="${item.y}" width="${item.w}" height="${item.h}" fill="${item.hi ? mix(family.hue, surface, isDark ? 0.22 : 0.12) : surface}" stroke="${stroke}" stroke-width="${item.hi ? 2.5 : 1.5}"/>` +
          (item.label ? `<text x="${item.x + item.w / 2}" y="${item.y + item.h / 2 + (item.sub ? -2 : 7)}" text-anchor="middle" font-family="${font}" font-size="21" fill="${item.hi ? hi : ink}" font-weight="${item.hi ? 700 : 400}">${escape(item.label)}</text>` : "") +
          (item.sub ? `<text x="${item.x + item.w / 2}" y="${item.y + item.h / 2 + 22}" text-anchor="middle" font-family="${font}" font-size="15" fill="${muted}">${escape(item.sub)}</text>` : "");
      case "arrow": {
        const angle = Math.atan2(item.y2 - item.y1, item.x2 - item.x1);
        const head = item.head === false ? "" : `<path d="M${item.x2} ${item.y2} L${item.x2 - 12 * Math.cos(angle - 0.45)} ${item.y2 - 12 * Math.sin(angle - 0.45)} M${item.x2} ${item.y2} L${item.x2 - 12 * Math.cos(angle + 0.45)} ${item.y2 - 12 * Math.sin(angle + 0.45)}" stroke="${stroke}" stroke-width="2"/>`;
        return `<line x1="${item.x1}" y1="${item.y1}" x2="${item.x2}" y2="${item.y2}" stroke="${stroke}" stroke-width="${item.hi ? 2.5 : 1.5}" ${item.dash ? 'stroke-dasharray="8 7"' : ""}/>${head}`;
      }
      case "text":
        return `<text x="${item.x}" y="${item.y}" font-family="${font}" font-size="${item.size ?? 20}" fill="${item.hi ? hi : muted}" font-weight="${item.hi ? 700 : 400}">${escape(item.value)}</text>`;
      case "dot":
        return `<circle cx="${item.x}" cy="${item.y}" r="${item.r}" fill="${item.hi ? hi : surface}" stroke="${item.hi ? hi : lineColor}" stroke-width="2"/>`;
      case "line":
        return `<polyline points="${item.points.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${stroke}" stroke-width="${item.hi ? 3 : 1.5}"/>`;
      case "diamond":
        return `<path d="M${item.x} ${item.y - item.r} L${item.x + item.r} ${item.y} L${item.x} ${item.y + item.r} L${item.x - item.r} ${item.y} Z" fill="${surface}" stroke="${hi}" stroke-width="2.5"/><text x="${item.x}" y="${item.y + 6}" text-anchor="middle" font-family="${font}" font-size="15" fill="${ink}">${item.label}</text>`;
      case "lock":
        return `<g transform="translate(${item.x} ${item.y})" fill="none" stroke="${hi}" stroke-width="3"><rect x="0" y="18" width="44" height="34"/><path d="M8 18 v-8 a14 14 0 0 1 28 0 v8"/></g>`;
      case "check":
        return `<path d="M${item.x} ${item.y} l10 10 l20 -22" fill="none" stroke="${hi}" stroke-width="4"/>`;
      default:
        return "";
    }
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${paper}"/>
  <g stroke-width="1">${gridLines.join("")}</g>
  <rect x="0" y="0" width="8" height="${H}" fill="${family.hue}" opacity="0"/>
  ${tiles.join("\n")}
  ${parts.join("\n")}
</svg>`;
}

function escape(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Trộn hai màu hex: t là phần của màu a.
function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => Number.parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => Number.parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v * t + pb[i] * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
}

mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
for (const [name, family] of Object.entries(families)) {
  if (only && only !== name) continue;
  for (const isDark of [false, true]) {
    const file = join(OUT, `${name}${isDark ? "-dark" : ""}.webp`);
    await sharp(Buffer.from(render(name, family, isDark))).webp({ quality: 80, effort: 6 }).toFile(file);
    const kb = statSync(file).size / 1024;
    if (kb > 80) console.warn(`${file} ${kb.toFixed(1)} KB > 80 KB`);
  }
}
console.log(`covers → ${OUT}`);
