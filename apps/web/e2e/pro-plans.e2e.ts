import { expect, test } from "@playwright/test";

// Trang giá: nút của mỗi gói nằm ngay dưới giá, trước danh sách gói; sổ tay có khối riêng dẫn tới /notebooks/.
for (const width of [390, 1440]) {
  test(`trang giá ${width}px: nút dưới giá, khối sổ tay, không cuộn ngang`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pro/");
    const pro = page.locator('li[data-tier="pro"]');
    const action = pro.getByRole("link", { name: "Mở khoá Pro" });
    await expect(action).toHaveAttribute("href", /\/me\/pro\//);
    const [button, plans] = await Promise.all([action.boundingBox(), pro.getByRole("list", { name: "Các gói Pro" }).boundingBox()]);
    expect(button!.y + button!.height).toBeLessThanOrEqual(plans!.y);
    await expect(page.getByRole("region", { name: "Sổ tay" }).getByRole("link", { name: "Mở sổ tay" })).toHaveAttribute("href", /\/notebooks\//);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
