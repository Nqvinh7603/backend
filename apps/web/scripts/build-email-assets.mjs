// Ảnh cho email (Spring Boot gửi, link tuyệt đối tới ${APP_BASE_URL}/email/...): email không dùng được SVG, WebP
// không hiện trong Outlook cho Windows, nên vẽ lại thành JPEG. Logo email (public/email/logo@2x.png) do build-brand-assets.mjs vẽ.
// Chạy: node scripts/build-email-assets.mjs  → public/email/covers/<họ>.jpg, <họ>-dark.jpg (1200×600, từ public/covers/families;
//                                            bản tối chỉ hiện ở ứng dụng thư theo prefers-color-scheme, như Apple Mail).
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const OUT = join(PUBLIC, "email");
mkdirSync(join(OUT, "covers"), { recursive: true });

const covers = readdirSync(join(PUBLIC, "covers", "families")).filter((file) => file.endsWith(".webp"));
for (const file of covers) {
  const target = join(OUT, "covers", file.replace(/\.webp$/, ".jpg"));
  await sharp(join(PUBLIC, "covers", "families", file)).flatten({ background: file.endsWith("-dark.webp") ? "#10151f" : "#ffffff" }).jpeg({ quality: 78, mozjpeg: true }).toFile(target);
}
const total = covers.reduce((sum, file) => sum + statSync(join(OUT, "covers", file.replace(/\.webp$/, ".jpg"))).size, 0);
console.log(`${covers.length} covers ${Math.round(total / 1024)} KB`);
