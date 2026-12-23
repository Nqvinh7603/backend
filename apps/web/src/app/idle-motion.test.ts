import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Hoạt ảnh CSS chạy mãi giữ Safari vẽ lại cả khi không ai làm gì (chủ dự án báo web lag hai lần, 12/2026). Chỉ những thứ tự biến mất
// khi xong việc mới được lặp vô hạn: chấm "đang gõ", thanh đang chạy code, cạnh sơ đồ của bước đang mở.
const ALLOWED = ["otto-typing", "coderun-slide", "sim-dash"];

const root = join(process.cwd(), "src");
const sheets = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".css"));

describe("idle motion", () => {
  it("given a page left open, when nobody touches it, then no style sheet keeps an animation running forever", () => {
    const endless = sheets.flatMap((file) => [...readFileSync(join(root, file), "utf8").matchAll(/animation:\s*([\w-]+)[^;{}]*\binfinite\b/g)].map((match) => `${file}: ${match[1]}`));
    expect(endless.length).toBeGreaterThan(0);
    expect(endless.filter((item) => !ALLOWED.some((name) => item.endsWith(`: ${name}`)))).toEqual([]);
  });
});
