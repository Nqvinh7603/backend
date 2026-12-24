import { expect, test, type Locator, type Page, type Route } from "@playwright/test";

// Lỗi 13/12/2026 (chủ dự án, prod 1600×900): đổi tab Viết code ↔ Review PR thì tên trang và hàng tab tụt xuống ~50px,
// gạch chân tab rời khỏi chữ, danh sách thành khung chờ mỗi lần quay lại tab. Kiểm: hàng tab đứng yên suốt lúc đổi tab
// (kể cả khi danh sách Review PR đang tải chậm), gạch chân dính đáy tab đang chọn, quay lại tab thì không tải lại từ đầu.
const reviewItems = Array.from({ length: 12 }, (_, i) => ({ slug: `pr-${i}`, order: i, level: "JUNIOR", topic: "java", minutes: 15, title: { vi: `PR số ${i}`, en: `PR ${i}` }, files: 3, attempts: 0, best: 0 }));

async function mock(page: Page, baseURL: string) {
  const state = { reviewCalls: 0 };
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL }]);
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (p === "/me") return json(route, { id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: { reviewPr: true, incidentLabs: true } });
    if (p === "/review-pr") {
      state.reviewCalls++;
      // Chậm như prod: đủ lâu để đo bố cục trong lúc đang tải.
      await new Promise((resolve) => setTimeout(resolve, 3000));
      return json(route, { items: reviewItems });
    }
    if (p === "/incident-labs") return json(route, { items: [] });
    if (p === "/code/exercises") return json(route, []);
    return json(route, {});
  });
  return state;
}

// Toạ độ trong trang (cộng scrollY): bấm thẻ có thể cuộn tới danh sách, nhưng bố cục phía trên không được xê dịch. Đọc khung và
// scrollY trong cùng một lần evaluate: trang đang cuộn mượt thì đọc hai lần riêng cho ra số lệch dù bố cục đứng yên.
// React có thể thay cả khối bằng bản vẽ ở trình duyệt đúng lúc đo (cùng chỗ, cùng cỡ): phần tử cũ đã rời trang thì ra số 0, đo lại.
const docBox = async (l: Locator) => {
  const read = () =>
    l.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { x: Math.round(b.x), y: Math.round(b.y + window.scrollY), width: Math.round(b.width), height: Math.round(b.height) };
    });
  let last = await read();
  await expect.poll(async () => (last = await read()).height).toBeGreaterThan(0);
  return last;
};
const box = async (page: Page, selector: string) => docBox(page.locator(selector).first());

test("Given the owner on Bài tập at 1600 wide, When switching Viết code ↔ Review PR, Then the header and tab bar never move and the underline stays on the active tab", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  const state = await mock(page, baseURL!);
  await page.goto("/project/");
  const tabs = page.getByRole("navigation", { name: "Loại bài tập" });
  await expect(tabs).toBeVisible();
  const header = await box(page, "h1");
  const bar = (await docBox(tabs));

  // Từ 13/12/2026 thẻ loại bài là hàng tab: thẻ đang chọn có viền màu nhấn (data-active) và link aria-current.
  const indicatorOnActive = async () => {
    await expect(tabs.locator("[data-active]")).toHaveCount(1);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText("Review PR");
  };

  await tabs.getByRole("link", { name: "Review PR", exact: true }).click();
  await expect(page.getByRole("region", { name: "Review PR" }).locator('[aria-busy="true"]')).toBeVisible();
  // Đang tải: không gì ở đầu trang xê dịch.
  expect(await box(page, "h1")).toEqual(header);
  expect(await docBox(tabs)).toEqual(bar);
  await indicatorOnActive();
  await expect(page.getByText("PR số 0")).toBeVisible();
  expect(await docBox(tabs)).toEqual(bar);

  await tabs.getByRole("link", { name: "Viết code", exact: true }).click();
  await expect(tabs.locator('[aria-current="page"]')).toHaveText("Viết code");
  expect(await docBox(tabs)).toEqual(bar);

  // Quay lại: danh sách hiện ngay (bản đã có), tải lại ở nền không hiện khung chờ.
  await tabs.getByRole("link", { name: "Review PR", exact: true }).click();
  await expect(page.getByText("PR số 0")).toBeVisible({ timeout: 1000 });
  await expect(page.getByRole("region", { name: "Review PR" }).locator('[aria-busy="true"]')).toHaveCount(0);
  expect(await box(page, "h1")).toEqual(header);
  expect(await docBox(tabs)).toEqual(bar);
  await indicatorOnActive();
  await expect.poll(() => state.reviewCalls).toBe(2);
});

// Lỗi 14/12/2026 (prod 1288×816): lưới thẻ cao ~900px, danh sách nằm dưới mép màn hình nên bấm thẻ không thấy gì đổi. Giờ
// thẻ là một hàng gọn và bấm thẻ thì cuộn tới danh sách nếu nó còn khuất: dòng Review PR đầu tiên phải nằm trong màn hình.
test("Given the owner on Bài tập at 1243×800, When clicking the Review PR card, Then the first Review PR row is in the viewport and the card reads as selected", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1243, height: 800 });
  await mock(page, baseURL!);
  await page.goto("/project/");
  const tabs = page.getByRole("navigation", { name: "Loại bài tập" });
  await expect(tabs).toBeVisible();
  // Hàng thẻ gọn (~100px). Poll: lúc Suspense đổi bản chờ → bản thật, nút cũ có thể vừa rời DOM.
  await expect.poll(async () => (await tabs.boundingBox())?.height ?? Infinity).toBeLessThan(140);
  await tabs.getByRole("link", { name: "Review PR", exact: true }).click();
  await expect(tabs.locator('[data-active] [aria-current="page"]')).toHaveText("Review PR");
  await expect(page.getByText("PR số 0")).toBeInViewport({ timeout: 8000 });
  // Safari 14/12: mép khung loại bài lấp ló ở đáy nên trang không cuộn, nhìn như bấm không ăn; danh sách tải xong thì WebKit
  // (không có scroll anchoring) kéo trang ngược lên. Khung phải lên nửa trên và ở yên đó cả khi danh sách đã về.
  await expect.poll(async () => (await page.locator('[data-kind-panel="review-pr"]').boundingBox())?.y ?? Infinity, { timeout: 4000 }).toBeLessThan(800 * 0.45);
  await page.waitForTimeout(3500);
  expect((await page.locator('[data-kind-panel="review-pr"]').boundingBox())!.y).toBeLessThan(800 * 0.45);
});

// SHOTS=<thư mục>: ảnh đầu trang Bài tập cho khách, thành viên, Pro ở 390 / 1440 / 1920, sáng và tối (kiểm tay bố cục).
const SHOTS = process.env.SHOTS;
const awsItems = (isPro: boolean) => [
  { slug: "s3", order: 1, mode: "CLI", access: "FREE", level: "junior", minutes: 15, title: { vi: "Tạo bucket S3", en: "Create an S3 bucket" }, summary: { vi: "Tạo bucket và bật versioning", en: "Create a bucket" }, locked: false, runs: 1, passed: true },
  { slug: "tf", order: 2, mode: "TERRAFORM", access: "PRO", level: "mid", minutes: 25, title: { vi: "VPC bằng Terraform", en: "VPC with Terraform" }, summary: { vi: "Dựng VPC hai subnet", en: "Two subnets" }, locked: !isPro, runs: 0, passed: false },
];
for (const who of ["guest", "member", "pro"] as const) {
  test(`Screens of Bài tập for ${who}`, async ({ page, baseURL }) => {
    test.skip(!SHOTS, "chỉ chạy khi có SHOTS");
    if (who !== "guest") await page.context().addCookies([{ name: "SESSION", value: who === "pro" ? "valid-pro-e2e" : "valid-member-e2e", url: baseURL! }]);
    await page.route("**/api/**", (route) => {
      const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
      if (p === "/me" && who === "guest") return route.fulfill({ status: 401, body: "" });
      const body = p === "/me" ? { id: 2, email: "m@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: who === "pro" ? "PRO" : "MEMBER", features: { awsLabs: true } } : p === "/aws-labs" ? { items: awsItems(who === "pro") } : p === "/code/exercises" ? [] : {};
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    });
    for (const scheme of ["light", "dark"] as const) {
      await page.addInitScript((theme) => localStorage.setItem("theme", theme), scheme);
      for (const width of [390, 1440, 1920]) {
        await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
        await page.goto("/project/");
        await page.waitForLoadState("load");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/hub-${who}-${width}-${scheme}.png` });
      }
    }
  });
}

// Lỗi 13/12/2026 trên Safari: trang vẽ 2 thẻ (Viết code, Dự án) rồi /api/me về mới chèn Review PR / Sự cố, hàng thẻ cao
// thêm ~300px và cả trang nhảy. Máy đã từng vào (quyền nhớ trong localStorage): thẻ có đủ ngay, hàng thẻ không đổi cỡ.
test("Given a member who opened Bài tập before, When the page loads and /api/me is slow, Then the kind cards are all there from the first frame and the row never grows", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.addInitScript(() => localStorage.setItem("sr_exercise_access", JSON.stringify({ reviewPr: true, incidentLabs: true, awsLabs: false })));
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL! }]);
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    if (p === "/me") {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return json({ id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: { reviewPr: true, incidentLabs: true } });
    }
    if (p === "/review-pr") return json({ items: reviewItems });
    if (p === "/incident-labs") return json({ items: [] });
    if (p === "/code/exercises") return json([]);
    return json({});
  });
  await page.goto("/project/");
  const tabs = page.getByRole("navigation", { name: "Loại bài tập" });
  await expect(tabs.locator("li")).toHaveCount(4);
  const before = (await docBox(tabs));
  await page.waitForTimeout(2500);
  await expect(tabs.locator("li")).toHaveCount(4);
  expect(await docBox(tabs)).toEqual(before);
});
