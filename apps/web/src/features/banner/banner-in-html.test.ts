import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// React gửi mọi khối Suspense trên 500 byte ở cuối HTML khi trang lớn: banner bọc Suspense hiện sau lần vẽ đầu và đẩy cả trang xuống
// (24/12/2026: CLS 0,087 ở /, /pro/, /roadmap/, /practice/ trên điện thoại). Banner phải nằm trong khung HTML đầu tiên.
describe("site banner in the first HTML", () => {
  const layout = fs.readFileSync(path.resolve(__dirname, "../../app/[lang]/layout.tsx"), "utf8");

  it("Given the site layout, Then the banner is rendered outside any Suspense boundary", () => {
    expect(layout).toContain("<SiteBannerSlot");
    for (const [boundary] of layout.matchAll(/<Suspense[\s\S]*?<\/Suspense>/g)) expect(boundary).not.toContain("SiteBannerSlot");
  });
});
