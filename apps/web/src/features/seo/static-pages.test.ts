import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isIndexable } from "@/features/access/gate";
import { CHALLENGE_SLUGS } from "@/features/challenge/challenge";
import { POLICY_SLUGS } from "@/features/pro/policy";
import { VOCAB_PATHS } from "@/features/vocab/paths";
import { STATIC_PAGE_PATHS } from "./static-pages";

// Mọi trang không tham số dưới app/[lang] phải hoặc vào sitemap (STATIC_PAGE_PATHS, Từ vựng), hoặc bị loại có lý do
// (cần đăng nhập, màn xác thực, noindex qua isIndexable). Thêm trang công khai mới mà quên khai báo thì test này đỏ.
const APP = path.join(__dirname, "../../app/[lang]");

function staticPages(dir: string, prefix = "/"): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isFile() && entry.name === "page.tsx") return [prefix];
    if (entry.isDirectory() && !entry.name.startsWith("[")) return staticPages(path.join(dir, entry.name), `${prefix}${entry.name}/`);
    return [];
  });
}

describe("trang tĩnh trong sitemap", () => {
  it("Given các trang không tham số trong app/[lang], When đối chiếu, Then trang công khai nào cũng có trong sitemap", () => {
    // Thử thách hôm nay có nguồn sitemap riêng (mỗi ngôn ngữ một slug).
    const listed = new Set([...STATIC_PAGE_PATHS, ...Object.values(VOCAB_PATHS), ...Object.values(CHALLENGE_SLUGS), ...Object.values(POLICY_SLUGS)]);
    const missing = staticPages(APP).filter((page) => isIndexable(page) && !listed.has(page));
    expect(missing).toEqual([]);
  });

  it("Given danh sách trang tĩnh, When đối chiếu với app/[lang], Then mọi path đều là trang có thật", () => {
    const pages = new Set(staticPages(APP));
    expect(STATIC_PAGE_PATHS.filter((page) => !pages.has(page))).toEqual([]);
  });
});
