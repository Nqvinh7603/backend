import "server-only";
import fs from "node:fs/promises";
import path from "node:path";

// Logo SVG trong public/icons/logos dạng data URI: satori (ảnh chia sẻ) không tải được đường dẫn tương đối. Thiếu file thì null.
const LOGO_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "public/icons/logos");
const logos = new Map<string, Promise<string | null>>();

export function logoData(logo: string) {
  let pending = logos.get(logo);
  if (!pending) {
    pending = fs.readFile(path.join(/*turbopackIgnore: true*/ LOGO_DIR, `${logo}.svg`)).then(
      (file) => `data:image/svg+xml;base64,${file.toString("base64")}`,
      () => null,
    );
    logos.set(logo, pending);
  }
  return pending;
}
