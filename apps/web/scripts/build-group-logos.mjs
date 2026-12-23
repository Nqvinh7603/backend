// Vẽ sẵn logo công nghệ của bảy nhóm Phỏng vấn ra public/icons/logos/<tên>.svg (Iconify "logos", màu thương hiệu).
// Chạy: node scripts/build-group-logos.mjs   (danh sách tên lấy từ src/features/interview/group-visual.ts và
// src/features/projects/techs.ts: logo công nghệ của Hồ sơ dự án, src/features/interview/tech-logo.tsx: ô chủ đề)
// File tĩnh thay cho SVG nhúng trong HTML: trang chủ và trang Phỏng vấn lặp các logo này, trình duyệt tải một lần rồi giữ.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "src/features/interview/group-visual.ts"), "utf8");
const techs = readFileSync(join(root, "src/features/projects/techs.ts"), "utf8");
const plates = readFileSync(join(root, "src/features/interview/tech-logo.tsx"), "utf8");
const names = [
  ...new Set([
    ...[...source.matchAll(/logos: \[([^\]]*)\]/g)].flatMap((match) => [...match[1].matchAll(/"([^"]+)"/g)].map((name) => name[1])),
    ...[...plates.matchAll(/^  \w+: "([^"#]+)",$/gm)].map((match) => match[1]),
    ...[...techs.matchAll(/\blogo: "([^"]+)"/g)].map((match) => match[1]),
  ]),
];
const set = createRequire(import.meta.url)("@iconify-json/logos/icons.json");
const out = join(root, "public/icons/logos");
mkdirSync(out, { recursive: true });
for (const name of names) {
  const icon = set.icons[name];
  if (!icon) throw new Error(`Không có logo "${name}" trong @iconify-json/logos`);
  const width = icon.width ?? set.width;
  const height = icon.height ?? set.height;
  writeFileSync(join(out, `${name}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>\n`);
}
console.log(`public/icons/logos: ${names.length} logo`);
