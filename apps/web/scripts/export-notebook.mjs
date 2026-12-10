// Xuất mọi trang Sổ tay đã viết thành PNG rộng 1080px (đăng Threads / Facebook), bản đầy đủ, nền sáng, dấu "steelreed.com".
// Trang /notebooks/export/ (features/notebook/export-view.tsx) vẽ mọi trang; script chụp từng [data-nb-sheet] bằng Chromium
// không giao diện (Playwright, như build-diagrams.mjs). /notebooks là của chủ site nên cần cookie SESSION của chủ site.
//
// Chạy ở máy (API giả, phiên "valid-owner-…" có cờ chủ site):
//   node scripts/mock-session-api.mjs 4790 &
//   API_ORIGIN=http://127.0.0.1:4790 npx next dev -p 4791 &
//   node scripts/export-notebook.mjs --base http://127.0.0.1:4791 --session valid-owner-export
// Với prod: --base https://steelreed.com --session <cookie SESSION của tài khoản chủ site>.
// Tuỳ chọn: --lang vi|en|all (mặc định all), --out <thư mục> (mặc định notebook-export/, đã gitignore), --scale 1|2 (mặc định 1).
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split(/\s*--/)
    .filter(Boolean)
    .map((pair) => {
      const [key, ...rest] = pair.split(/\s+/);
      return [key, rest.join(" ") || true];
    }),
);
const base = new URL(args.base ?? "http://127.0.0.1:4791");
const session = args.session ?? process.env.NOTEBOOK_SESSION;
const langs = !args.lang || args.lang === "all" ? ["vi", "en"] : [args.lang];
const out = args.out ? join(process.cwd(), args.out) : join(ROOT, "notebook-export");
const scale = Number(args.scale ?? 1);
if (!session) {
  console.error("Thiếu --session (cookie SESSION của chủ site) hoặc biến NOTEBOOK_SESSION.");
  process.exit(1);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: scale, colorScheme: "light" });
await context.addCookies([{ name: "SESSION", value: session, url: base.origin }]);
const page = await context.newPage();
let count = 0;
try {
  for (const lang of langs) {
    const url = new URL(`${lang === "en" ? "/en" : ""}/notebooks/export/`, base);
    const response = await page.goto(url.href, { waitUntil: "networkidle" });
    if (!response?.ok()) throw new Error(`${url.href}: HTTP ${response?.status()} (phiên có phải của chủ site?)`);
    await page.evaluate(() => document.fonts.ready);
    // Lớp phủ cuộn được: kéo khung nhìn cao bằng toàn bộ nội dung để mỗi trang nằm trọn trong khung khi chụp.
    const height = await page.locator("[data-nb-export-root]").evaluate((element) => element.scrollHeight);
    await page.setViewportSize({ width: 1080, height: Math.max(1350, Math.ceil(height)) });
    const sheets = page.locator("[data-export-name]");
    const dir = join(out, lang);
    mkdirSync(dir, { recursive: true });
    for (let index = 0; index < (await sheets.count()); index++) {
      const sheet = sheets.nth(index);
      const name = await sheet.getAttribute("data-export-name");
      const file = join(dir, `${name}.png`);
      await sheet.locator("[data-nb-sheet]").screenshot({ path: file });
      count++;
      console.log(file);
    }
    await page.setViewportSize({ width: 1080, height: 1350 });
  }
} finally {
  await browser.close();
}
console.log(`${count} ảnh trong ${out}`);
