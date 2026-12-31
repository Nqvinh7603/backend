import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import matter from "gray-matter";

// Nộp sai một bài SQL thì trang phải nói vì sao, chạy bằng PostgreSQL thật trong trình duyệt (PGlite):
// lỗi hay gặp của bài (front matter `mistakes`) có lý do viết sẵn; sai kiểu khác thì nói lệch ở đâu; câu SQL lỗi thì giải nghĩa lỗi.
// SHOTS=<thư mục> thì chụp thêm ảnh từng cỡ, sáng và tối.
const SHOTS = process.env.SHOTS;
const SLUG = "deposits-left-join-trap";
const SIZES = [{ width: 390, height: 844 }, { width: 1243, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }];

type Exercise = { solution: string; mistakes: { sql: string; why: { vi: string; en: string } }[] };
const read = (slug: string) => matter(fs.readFileSync(path.resolve(__dirname, "../../../src/content/sql-practice/exercises", `${slug}.md`), "utf8")).data as Exercise;
const exercise = read(SLUG);
// Bài dùng bảng riêng (sao kê, giao hàng): cả ba bảng phải có dữ liệu trong trình duyệt, không chỉ lúc build.
const OTHER_TABLES = ["bank-statement-reconcile", "late-shipments-by-carrier"];

const plain = (text: string) => text.replaceAll("`", "");

async function submit(page: Page, sql: string) {
  const phone = page.viewportSize()!.width < 600;
  if (phone) await page.getByRole("tab", { name: "Code", exact: true }).click();
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(sql);
  await page.getByRole("button", { name: "Nộp bài" }).click();
}

async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${page.viewportSize()!.width}-${scheme}.png`) });
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
}

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.use({ viewport: size, deviceScaleFactor: size.width === 1243 ? 1.8 : 1 });

    test("Given wrong, broken and right queries, When submitting each, Then the wrong ones say why and the right one passes", async ({ page, baseURL }) => {
      test.setTimeout(90_000);
      await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL! }]);
      await page.goto(`/practice/sql/${SLUG}/`);
      const why = page.locator("[data-why-wrong]");

      await submit(page, exercise.mistakes[0].sql);
      await expect(why).toContainText(plain(exercise.mistakes[0].why.vi), { timeout: 45_000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await shoot(page, "sql-known");

      await submit(page, "SELECT id AS user_id, 1 AS total_deposit FROM users");
      await expect(why).toContainText("total_deposit");
      await expect(why).not.toContainText(plain(exercise.mistakes[0].why.vi));
      await shoot(page, "sql-other");

      await submit(page, "SELECT id, SUM(amount) FROM transactions");
      await expect(why).toContainText("GROUP BY");
      await shoot(page, "sql-error");

      await submit(page, exercise.solution);
      await expect(page.getByText("Đúng. Kết quả khớp với lời giải.")).toBeVisible();
      await expect(why).toHaveCount(0);
    });

    for (const slug of OTHER_TABLES) {
      test(`Given ${slug}, When submitting a known mistake then the solution, Then both are graded on the page's own data`, async ({ page, baseURL }) => {
        test.setTimeout(90_000);
        await page.context().addCookies([{ name: "SESSION", value: "valid-pro-e2e", url: baseURL! }]);
        await page.goto(`/practice/sql/${slug}/`);
        await shoot(page, slug);
        const { solution, mistakes } = read(slug);

        await submit(page, mistakes[0].sql);
        await expect(page.locator("[data-why-wrong]")).toContainText(plain(mistakes[0].why.vi), { timeout: 45_000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

        await submit(page, solution);
        await expect(page.getByText("Đúng. Kết quả khớp với lời giải.")).toBeVisible();
        await shoot(page, `${slug}-right`);
      });
    }

    test("Given the SQL list, When it opens, Then the new exercises are there and nothing scrolls sideways", async ({ page }) => {
      await page.goto("/practice/sql/");
      await expect(page.locator('a[href*="/practice/sql/bank-statement-reconcile/"]').first()).toBeAttached();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await shoot(page, "sql-list");
    });
  });
}
