// Đặt mtime của mọi file trong một thư mục theo NỘI DUNG file (sha1 → giây), thư mục và symlink thì một mốc cố định.
//   node .github/scripts/stable-mtimes.mjs <thư mục>
// Vì sao: layer Docker ghi cả mtime. cp -R / next build cho mọi file mtime mới mỗi lần, nên layer không đổi nội dung
// (node_modules, public/) vẫn ra digest mới và bị đẩy lại toàn bộ lên GHCR. Lấy mtime từ nội dung: cùng nội dung thì cùng
// layer (docker push bỏ qua), file đổi nội dung thì đổi mtime (ETag / Last-Modified của file tĩnh vẫn đổi theo).
import { createHash } from "node:crypto";
import { lutimesSync, readdirSync, readFileSync, utimesSync } from "node:fs";
import { join } from "node:path";

const BASE = 1_500_000_000; // 2017-07-14: mọi mtime nằm trong [BASE, BASE + 2^28)
const root = process.argv[2];
if (!root) {
  console.error("usage: stable-mtimes.mjs <dir>");
  process.exit(2);
}

let files = 0;
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      lutimesSync(path, BASE, BASE);
    } else if (entry.isDirectory()) {
      walk(path);
      utimesSync(path, BASE, BASE);
    } else if (entry.isFile()) {
      const t = BASE + parseInt(createHash("sha1").update(readFileSync(path)).digest("hex").slice(0, 7), 16);
      utimesSync(path, t, t);
      files++;
    }
  }
}
walk(root);
utimesSync(root, BASE, BASE);
console.log(`stable mtimes: ${files} files under ${root}`);
