import { expect, test } from "@playwright/test";
import { waitUntilRunning } from "./running";

test("Phỏng vấn: trả lời ngay một câu, biết đúng sai, sang câu nhóm khác; ô tìm lọc được ô chủ đề", async ({ page }) => {
  await page.goto("/interview/");
  const card = page.getByRole("region", { name: "Làm thử câu trắc nghiệm" });
  const options = card.getByRole("group", { name: "Các lựa chọn" }).getByRole("button");
  await expect(options).toHaveCount(4);
  const question = await card.getByRole("heading").innerText();
  const height = (await card.boundingBox())!.height;
  await waitUntilRunning(page, ".try-option");
  await options.first().click();
  await expect(card.getByText(/^(Chính xác|Chưa đúng)$/)).toBeVisible();
  // Chọn là khoá: đúng một đáp án đúng, bấm ô khác không đổi gì.
  await expect(card.locator('[data-state="right"].try-option')).toHaveCount(1);
  await options.nth(2).click({ force: true });
  await expect(options.first()).toHaveAttribute("aria-pressed", "true");
  expect(Math.abs((await card.boundingBox())!.height - height)).toBeLessThan(80);
  await card.getByRole("button", { name: "Câu tiếp" }).click();
  await expect(card.getByRole("heading")).not.toHaveText(question);
  await expect(card.getByRole("heading")).toBeFocused();

  await page.getByRole("searchbox", { name: "Tìm chủ đề hoặc câu hỏi…" }).fill("kafka");
  await expect(page.locator(".hub-tile")).toHaveCount(1);
});

test("Phỏng vấn trên điện thoại: ô tìm và ô chủ đề đầu tiên nằm trong màn đầu, không cuộn ngang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/interview/");
  await expect(page.getByRole("searchbox", { name: "Tìm chủ đề hoặc câu hỏi…" })).toBeInViewport();
  await expect(page.locator(".hub-tile").first()).toBeInViewport({ ratio: 0.5 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

// Logo (tính cả phiến sáng của nền tối) không được chạm số câu, đơn vị và dòng "Đã học": ô hẹp nhất là lúc vừa lên bốn cột.
for (const path of ["/interview/", "/en/interview/", "/", "/en/"]) {
  test(`Ô chủ đề ở ${path}: logo không đè chữ ở mọi bề rộng`, async ({ page }) => {
    // Thanh bên không trượt khi đổi khung hình, nếu không ô còn đang co lại lúc đo.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await expect(page.locator(".hub-tile").first()).toBeVisible();
    await page.waitForLoadState("load");
    await page.evaluate(async () => { await document.fonts.ready; });
    const problems: string[] = [];
    for (const width of [360, 390, 700, 768, 1024, 1180, 1243, 1340, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      problems.push(
        ...(await page.locator(".hub-tile").evaluateAll(
          (tiles, at) =>
            tiles.flatMap((tile) => {
              const learned = tile.querySelector(".hub-learned");
              if (learned && !learned.textContent) learned.textContent = "Đã học 88/94";
              const art = (tile.querySelector(".tt-art .tech-plate") ?? tile.querySelector(".tt-art"))!.getBoundingClientRect();
              return [...tile.querySelectorAll(".tt-number, .tt-unit, .hub-learned, .hub-progress")].flatMap((part) => {
                const range = document.createRange();
                range.selectNodeContents(part);
                const overlap = [...range.getClientRects()].map((box) => (box.bottom > art.top && box.top < art.bottom ? Math.round(box.right - art.left) : 0));
                const most = Math.max(0, ...overlap);
                return most > 0 ? [`${at}px ${tile.querySelector(".tt-title")!.textContent}: .${part.className} ${most}px`] : [];
              });
            }),
          width,
        )),
      );
    }
    expect(problems).toEqual([]);
  });
}
