import path from "node:path";
import { expect, test } from "@playwright/test";

// Luyện tập: tám ô loại bài, một nút chính; khách bấm loại sau cổng thì tới bài mẫu, không tới trang đăng nhập.
for (const width of [390, 1440]) {
  test(`tám loại bài, khách mở được bài mẫu, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/practice/");
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Java", "SQL", "Chạy từng dòng", /Review PR/, /Sự cố production/, "Bài tập MiniWallet", /AWS lab/, "Mô phỏng hệ thống"]);
    await expect(page.locator(".kind")).toHaveCount(8);
    await expect(page.locator(".ps-action:visible")).toHaveCount(1);
    await expect(page.locator(".ps-action:visible")).toBeInViewport();
    const review = page.locator("#hub-review");
    await expect(review.getByRole("link", { name: "Review PR", exact: true })).toHaveAttribute("href", /\/practice\/sample\/review-pr/);
    await expect(review).toContainText("Xem bài mẫu");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

// Bấm vào đâu trong ô cũng mở trang của ô đó, không chỉ dòng tên.
for (const url of ["/practice/", "/project/"])
  for (const width of [390, 1440])
    test(`bấm chỗ nào trong ô cũng được, ${url} ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(url);
      const tiles = page.locator(".kind:has(.kind-link)");
      await expect(tiles.first()).toBeVisible();
      const missed = await tiles.evaluateAll((nodes) =>
        nodes.flatMap((tile) => {
          tile.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
          const box = tile.getBoundingClientRect();
          return [[0.5, 0.5], [0.15, 0.85], [0.85, 0.75], [0.5, 0.2]].filter(([x, y]) => !document.elementFromPoint(box.left + box.width * x, box.top + box.height * y)?.closest("a, button")).map((at) => `${tile.id || tile.getAttribute("data-art")} ${at}`);
        }),
      );
      expect(missed).toEqual([]);
      await page.goto(url);
      const from = page.url();
      const tile = page.locator(".kind:has(.kind-link):not([data-active])").last();
      await tile.scrollIntoViewIfNeeded();
      const box = (await tile.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page).not.toHaveURL(from);
    });

// Mọi trang con của Luyện tập có đúng một nút quay về, dẫn về trang cha, ở đầu trang.
const PARENTS = { "/project/": "/practice/", "/practice/sql/": "/practice/", "/practice/trace/": "/practice/", "/practice/sample/review-pr/": "/practice/", "/practice/sample/incident-labs/": "/practice/", "/practice/sample/aws-labs/": "/practice/", "/architecture/": "/practice/", "/architecture/cache-aside/": "/architecture/", "/thu-thach/": "/practice/", "/project/ke-thua-dong-goi-va-da-hinh/": "/project/" };
const SHOTS = process.env.SHOTS;
for (const width of [390, 1243, 1440, 1920]) {
  test(`mỗi trang con có một nút quay về trang cha, ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    for (const [url, parent] of Object.entries(PARENTS)) {
      await page.goto(url);
      const back = page.locator("[data-back]:visible");
      await expect(back, url).toHaveCount(1);
      await expect(back, url).toBeInViewport();
      expect((await back.getAttribute("href"))!.split("?")[0].replace(/\/?$/, "/"), url).toBe(parent);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), url).toBe(0);
    }
    if (!SHOTS) return;
    for (const url of ["/practice/", "/project/", "/practice/sql/", "/practice/trace/", "/practice/sample/review-pr/", "/architecture/", "/en/practice/"]) {
      await page.goto(url);
      await page.waitForTimeout(700);
      for (const scheme of ["light", "dark"] as const) {
        await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(SHOTS, `lt${url.replaceAll("/", "-")}${width}-${scheme}.png`) });
      }
    }
  });
}
