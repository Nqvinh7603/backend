import { expect, test, type Page } from "@playwright/test";

// Lộ trình: chặng 1 và ba bài đầu mỗi chặng sau đọc miễn phí, bài còn lại cần Pro hay một lượt đọc thử; bài của chặng 8 tới 13 mở ra vẫn thấy mình
// đang ở Lộ trình. Bản web chạy thử cần CONTENT_TOKEN=check-gate thì lượt đọc thử mới tính được.
const PRO_LESSON = "/learn/noi-postgresql/";
const LAST_HEADING = "Tự làm";

async function signIn(page: Page, session: string) {
  await page.context().addCookies([{ name: "SESSION", value: session, url: "http://localhost:" + (process.env.E2E_PORT ?? 4520) }]);
}
const noSideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const width of [390, 1243]) {
  test(`khách ${width}px: bài miễn phí đọc trọn, bài Pro chỉ có phần đầu`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/learn/ham/");
    await expect(page.locator("[data-paywall]")).toHaveCount(0);

    await page.goto(PRO_LESSON);
    await expect(page.locator("[data-paywall]")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Đọc trọn bài này miễn phí" })).toBeVisible();
    await expect(page.locator(".lesson-body").getByRole("heading", { name: LAST_HEADING })).toHaveCount(0);
    expect(await noSideways(page)).toBe(0);
    await page.screenshot({ path: `test-results/bai-pro-${width}.png`, fullPage: true });

    await page.goto("/roadmap/#web-spring");
    const row = page.locator('a.path-lesson[href="/learn/noi-postgresql/"]');
    await expect(row).toContainText("Pro");
    await expect(page.locator('a.path-lesson[href="/learn/maven/"]')).not.toContainText("Pro");
    expect(await noSideways(page)).toBe(0);
    await page.screenshot({ path: `test-results/lo-trinh-${width}.png` });
  });
}

test("không một biến thể URL nào của bài Pro trả bản đầy đủ cho khách", async ({ request }) => {
  for (const url of [PRO_LESSON, `/en${PRO_LESSON}`, "/learn/noi-postgresql", "/learn/noi-postgresql/teaser/", "/LEARN/noi-postgresql/", `${PRO_LESSON}?_rsc=x`, "/learn/noi-postgresql.rsc", "/learn/noi-postgresql/index.rsc"]) {
    const body = await (await request.get(url)).text();
    expect(body, url).not.toContain("data-lesson-finish");
    expect(body, url).not.toMatch(/>(Tự làm|Your turn)<\/h2>/);
  }
  const rsc = await (await request.get(PRO_LESSON, { headers: { RSC: "1" } })).text();
  expect(rsc).not.toContain("data-lesson-finish");
  for (const url of ["/learn/noi-postgresql/index.txt", "/learn/noi-postgresql.html"]) expect((await request.get(url)).status(), url).toBe(404);
});

test("Pro đọc trọn; tài khoản miễn phí mở bằng lượt đọc thử, chuyển trang trong web thì không trừ lượt", async ({ page, context }) => {
  await signIn(page, "valid-pro-lesson");
  await page.goto(PRO_LESSON);
  await expect(page.locator("[data-paywall]")).toHaveCount(0);
  await expect(page.locator("[data-lesson-finish]")).toBeVisible();

  await context.clearCookies();
  await signIn(page, "valid-trial-lesson");
  await page.goto("/learn/spring-boot-dau-tien/");
  await expect(page.locator("[data-lesson-finish]")).toBeVisible();
  await page.locator("[data-lesson-finish] a").first().click();
  await expect(page).toHaveURL(/nhan-du-lieu-tu-request/);
  await expect(page.locator("[data-paywall]")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-paywall]")).toHaveCount(0);
  await expect(page.locator("[data-lesson-finish]")).toBeVisible();
});

test("bài của chặng 8 mở từ Lộ trình: menu vẫn ở Lộ trình, có đường về chặng và bài tiếp theo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/roadmap/#nhieu-nguoi-cung-luc");
  await page.locator("#nhieu-nguoi-cung-luc-lessons a.path-lesson").first().click();
  await expect(page).toHaveURL(/\/posts\/thread-va-concurrency-co-ban\/\?from=roadmap$/);
  const current = page.locator('aside [aria-current="page"], nav [aria-current="page"]').filter({ hasText: "Lộ trình" });
  await expect(current.first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Chặng 8: Đa luồng và transaction" })).toHaveAttribute("href", "/roadmap/#nhieu-nguoi-cung-luc");
  await page.screenshot({ path: "test-results/chang-8.png" });
  await page.getByRole("link", { name: "Vào học" }).click();
  await expect(page).toHaveURL(/race-condition-volatile-deadlock\/\?from=roadmap$/);
  await expect(current.first()).toBeVisible();

  // Mở từ Thư viện thì menu ở Thư viện, đường về chặng vẫn còn.
  await page.goto("/posts/thread-va-concurrency-co-ban/");
  await expect(page.getByRole("link", { name: "Chặng 8: Đa luồng và transaction" })).toBeVisible();
  await expect(current).toHaveCount(0);
});

for (const [name, path, count, nextTitle] of [
  ["bài học chặng 5", "/learn/noi-postgresql/", 20, /Flyway/],
  ["bài viết chặng 8", "/posts/thread-va-concurrency-co-ban/?from=roadmap", 7, /Race condition/],
] as const) {
  for (const width of [390, 1243, 1920]) {
    test(`${name} ${width}px: mở danh sách bài của chặng ngay trên đầu bài, bài đang đọc được tô, bấm là sang bài khác`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await page.screenshot({ path: `test-results/thanh-${count}-${width}.png` });
      await page.getByRole("button", { name: /Các bài của chặng/ }).click();
      const list = page.getByRole("dialog").getByRole("list", { name: "Các bài của chặng" });
      await expect(list.getByRole("link")).toHaveCount(count);
      await expect(list.locator('[aria-current="page"]')).toBeInViewport();
      expect(await noSideways(page)).toBe(0);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/mo-${count}-${width}.png` });
      const target = list.getByRole("link", { name: nextTitle });
      const href = (await target.getAttribute("href"))!;
      await target.click();
      await expect(page).toHaveURL(new RegExp(href.replace("?", "\\?") + "$"));
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  }
}
