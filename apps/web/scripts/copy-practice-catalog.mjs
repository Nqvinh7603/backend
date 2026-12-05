// Chép phần công khai của bộ bài Luyện code (apps/api/src/main/resources/exercises) cho image chạy của web:
// mỗi bài chỉ exercise.properties, statement.<lang>.md và Main.java (code mẫu ở gốc bài: thành viên nào cũng đọc được,
// bản xem trước cho khách hiện code mẫu của bài free). solution/, examples/, hidden/ và mọi file khác không bao giờ được
// chép (lời giải và test ẩn chỉ nằm ở API). Trang /project/, /practice/<slug>/ và editor trong
// /project/<lab>/ đọc thư mục này lúc chạy qua EXERCISES_DIR (features/practice/server/catalog.ts).
//   node scripts/copy-practice-catalog.mjs <thư mục bài của API> <thư mục đích>
// Dùng ở apps/web/Dockerfile (bước build) và .github/workflows/platform.yml (ghép image CI). Test: copy-practice-catalog.test.ts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SLUG = /^[a-z0-9-]{1,120}$/;
const PUBLIC_FILE = /^(exercise\.properties|statement\.[a-z]{2}\.md|Main\.java)$/;

export function copyPracticeCatalog(source, target) {
  if (!fs.existsSync(source)) throw new Error(`copy-practice-catalog: ${source} không tồn tại`);
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  const copied = [];
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!entry.isDirectory() || !SLUG.test(entry.name)) continue;
    const dir = path.join(source, entry.name);
    if (!fs.existsSync(path.join(dir, "exercise.properties"))) continue;
    fs.mkdirSync(path.join(target, entry.name));
    for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
      if (file.isFile() && PUBLIC_FILE.test(file.name)) fs.copyFileSync(path.join(dir, file.name), path.join(target, entry.name, file.name));
    }
    copied.push(entry.name);
  }
  if (!copied.length) throw new Error(`copy-practice-catalog: không có bài nào trong ${source}`);
  return copied;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, target] = process.argv.slice(2);
  if (!source || !target) {
    console.error("usage: node scripts/copy-practice-catalog.mjs <source> <target>");
    process.exit(2);
  }
  const copied = copyPracticeCatalog(path.resolve(source), path.resolve(target));
  console.log(`copy-practice-catalog: ${copied.length} bài → ${target}`);
}
