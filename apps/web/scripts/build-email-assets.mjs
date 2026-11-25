// Ảnh cho email (Spring Boot gửi, link tuyệt đối tới ${APP_BASE_URL}/email/...): email không dùng được SVG, WebP
// không hiện trong Outlook cho Windows, nên vẽ lại thành PNG/JPEG.
// Chạy: node scripts/build-email-assets.mjs  → public/email/logo@2x.png (64×64, hiện ở 32×32)
//                                            và public/email/covers/<họ>.jpg, <họ>-dark.jpg (1200×600, từ public/covers/families;
//                                            bản tối chỉ hiện ở ứng dụng thư theo prefers-color-scheme, như Apple Mail).
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const OUT = join(PUBLIC, "email");
mkdirSync(join(OUT, "covers"), { recursive: true });

// Cùng hình với BrandBadge (features/brand/logo.tsx): ô vuông gradient navy, chữ B ghép từ hai khối server.
const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1e3a8a"/><stop offset="1" stop-color="#2563eb"/></linearGradient></defs>
  <rect width="32" height="32" fill="url(#g)"/>
  <g transform="translate(4.3 4.3) scale(0.98)">
    <g fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round">
      <path d="M6 4.5h8a2.6 2.6 0 0 1 2.6 2.6v1.8a2.6 2.6 0 0 1-2.6 2.6H6z"/>
      <path d="M6 12.5h9.5a2.6 2.6 0 0 1 2.6 2.6v1.8a2.6 2.6 0 0 1-2.6 2.6H6z"/>
    </g>
    <g fill="#fff"><circle cx="12.6" cy="8" r="1.25"/><circle cx="14.1" cy="16" r="1.25"/></g>
  </g>
</svg>`;
await sharp(Buffer.from(logo), { density: 288 }).resize(64, 64).png({ compressionLevel: 9 }).toFile(join(OUT, "logo@2x.png"));

const covers = readdirSync(join(PUBLIC, "covers", "families")).filter((file) => file.endsWith(".webp"));
for (const file of covers) {
  const target = join(OUT, "covers", file.replace(/\.webp$/, ".jpg"));
  await sharp(join(PUBLIC, "covers", "families", file)).flatten({ background: file.endsWith("-dark.webp") ? "#10151f" : "#ffffff" }).jpeg({ quality: 78, mozjpeg: true }).toFile(target);
}
const total = covers.reduce((sum, file) => sum + statSync(join(OUT, "covers", file.replace(/\.webp$/, ".jpg"))).size, 0);
console.log(`logo@2x.png ${statSync(join(OUT, "logo@2x.png")).size} B, ${covers.length} covers ${Math.round(total / 1024)} KB`);
