import path from "node:path";
import { expect, test } from "@playwright/test";

// Trắc nghiệm: làm sai thì có nút làm một câu khác cùng bộ, xong thì về lượt chính. Khách, chỉ câu miễn phí.
// SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;

for (const { width, scheme } of [{ width: 390, scheme: "light" }, { width: 1243, scheme: "dark" }, { width: 1440, scheme: "dark" }, { width: 1920, scheme: "light" }] as const)
  test(`Given a missed question at ${width}, Then a related one is offered and the main round goes on after it`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 }, colorScheme: scheme, deviceScaleFactor: width === 1243 ? 1.8 : 1 });
    const page = await context.newPage();
    await page.addInitScript((value) => localStorage.setItem("theme", value), scheme);
    await page.goto("/interview/quiz/");
    const options = page.getByRole("group", { name: "Các lựa chọn" }).getByRole("button");
    const related = page.getByRole("button", { name: "Làm câu cùng ý" });
    const counter = page.getByText(/^\d+ \/ \d+$/).first();
    // Chọn A tới khi gặp một câu sai mà bộ của nó còn câu miễn phí khác.
    for (let i = 0; i < 40; i++) {
      await options.first().click();
      await expect(page.getByRole("button", { name: "Câu tiếp" })).toBeVisible();
      if (await related.isVisible()) break;
      await page.getByRole("button", { name: "Câu tiếp" }).click();
    }
    await expect(related).toBeVisible();
    const before = Number((await counter.innerText()).split(" / ")[0]);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `same-idea-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await related.click();
    await expect(page.getByText("Một câu khác cùng bộ với câu vừa sai.")).toBeVisible();
    await options.first().click();
    await expect(related).toBeHidden();
    await page.getByRole("button", { name: "Câu tiếp" }).click();
    await expect(counter).toHaveText(new RegExp(`^${before + 1} / `));
    await context.close();
  });
