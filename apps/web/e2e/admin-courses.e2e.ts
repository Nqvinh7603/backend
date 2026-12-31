import { expect, test } from "@playwright/test";
import { mockApi, users } from "./mock-api";

// Quản trị › Khoá học với API giả: số người tham gia từng khoá, danh sách người học, lọc nằm trong URL, bảng rộng cuộn trong khung.
const STATS = [
  { course: "ewallet", title: "Spring Boot thực chiến: xây ví điện tử và deploy lên AWS", free: false, chapters: 14, joined: 3, joined7d: 3, bought: 2, max: 1, trial: 5, started: 4, finished: 0 },
  { course: "git", title: "Git và GitHub thực chiến khi làm việc cùng AI agent", free: true, chapters: 10, joined: 41, joined7d: 41, bought: 0, max: 0, trial: 0, started: 12, finished: 1 },
];
const LEARNERS = [
  { userId: 11, name: "Nguyễn Thị Phương Thảo Nguyên", email: "nguoi.hoc.co.email.rat.dai.de.kiem.tra@example.com", course: "git", via: "FREE", joinedAt: "2026-12-26T08:00:00Z", done: 3, chapters: 10, lastChapter: 4, lastReadAt: "2026-12-26T08:30:00Z" },
  { userId: 12, name: null, email: "b@example.com", course: "ewallet", via: "TRIAL", joinedAt: "2026-12-25T08:00:00Z", done: 0, chapters: 14, lastChapter: null, lastReadAt: null },
];

for (const { width, theme } of [{ width: 390, theme: "light" }, { width: 1243, theme: "dark" }, { width: 1440, theme: "light" }, { width: 1920, theme: "light" }] as const)
  test(`Given learners, Then the counts and the names are there, and filters go to the API (${width} ${theme})`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await mockApi(page, baseURL!, { me: users.owner });
    const asked: string[] = [];
    await page.route("**/api/admin/courses/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith("/stats")) return route.fulfill({ json: STATS });
      asked.push(url.search);
      const items = LEARNERS.filter((row) => !url.searchParams.get("course") || row.course === url.searchParams.get("course"));
      return route.fulfill({ json: { items, total: items.length, page: 0, size: 50 } });
    });
    await page.goto("/admin/courses/");
    await expect(page.getByRole("row", { name: /Git và GitHub.*41/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Nguyễn Thị Phương Thảo Nguyên" })).toHaveAttribute("href", "/admin/people/?user=11");
    await expect(page.getByText("Chưa mở chương nào")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/admin-courses-${width}-${theme}.png` });
    await page.getByRole("button", { name: "Xem người học Xây ví" }).click();
    await expect(page).toHaveURL(/course=ewallet/);
    await expect(page.getByText("b@example.com")).toBeVisible();
    await expect(page.getByText("Nguyễn Thị Phương Thảo Nguyên")).toHaveCount(0);
    expect(asked.some((search) => search.includes("course=ewallet"))).toBe(true);
  });
