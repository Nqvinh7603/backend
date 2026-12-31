import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Gợi ý khi gõ trong editor Java và SQL: hiện đúng chỗ, Tab chèn, tự thêm import, không tràn màn hình.
const SHOTS = process.env.SHOTS;
const shoot = async (page: Page, name: string, width: number) => {
  if (!SHOTS) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, `${name}-${width}-${scheme}.png`) });
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
};
const write = async (page: Page, text: string) => {
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(text);
};

for (const width of [390, 1243, 1920]) {
  test.describe(`${width}`, () => {
    test.use({ viewport: { width, height: width < 600 ? 844 : 900 } });
    const popup = (page: Page) => page.locator(".cm-tooltip-autocomplete");
    const inside = async (page: Page) => {
      const box = (await popup(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    };

    test("Given a SQL exercise, When typing, Then tables and columns are suggested and Tab inserts", async ({ page, baseURL }) => {
      await page.context().addCookies([{ name: "SESSION", value: "valid-pro-e2e", url: baseURL! }]);
      await page.goto("/practice/sql/late-shipments-by-carrier/");
      if (width < 600) await page.getByRole("tab", { name: "Code", exact: true }).click();
      await write(page, "SELECT s. FROM ");
      await page.keyboard.type("shi");
      await expect(popup(page)).toContainText("shipments");
      await inside(page);
      await shoot(page, "goi-y-sql-bang", width);
      await page.keyboard.press("Tab");
      await expect(page.locator(".cm-content").first()).toHaveText("SELECT s. FROM shipments");
      await write(page, "SELECT  FROM shipments s");
      for (let i = 0; i < " FROM shipments s".length; i++) await page.keyboard.press("ArrowLeft");
      await page.keyboard.type("s.d");
      await expect(popup(page)).toContainText("delivered_at");
      await expect(popup(page)).toContainText("timestamptz");
      await shoot(page, "goi-y-sql-cot", width);
      await page.keyboard.press("Escape");
      await expect(popup(page)).toHaveCount(0);
    });

    test("Given a Java editor, When a class is picked, Then the import is added and its methods follow", async ({ page }) => {
      await page.goto("/practice/trace/");
      const code = page.locator(".cm-content").first();
      await expect(code).toBeVisible();
      await write(page, "void main() {\nvar orders = new ");
      await page.keyboard.type("ArrayL");
      await expect(popup(page)).toContainText("java.util");
      await inside(page);
      await shoot(page, "goi-y-java-lop", width);
      await page.keyboard.press("Tab");
      await expect(code).toContainText("import java.util.ArrayList;");
      await expect(code).toContainText("new ArrayList<>()");
      await page.keyboard.type(";");
      await page.keyboard.press("Enter");
      await page.keyboard.type("orders.");
      await expect(popup(page)).toContainText("add");
      await expect(popup(page)).toContainText("stream");
      await shoot(page, "goi-y-java-ham", width);
      await page.keyboard.type("siz", { delay: 60 });
      await expect(popup(page).locator("[aria-selected]")).toContainText("size");
      await page.keyboard.press("Enter");
      await expect(code).toContainText("orders.size()");
    });
  });
}
