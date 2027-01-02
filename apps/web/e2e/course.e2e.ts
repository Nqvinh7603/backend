import { expect, test, type Page, type Route } from "@playwright/test";
import { PAID_TEXT } from "../scripts/lib/mock-course.mjs";

// Khoá học (features/course) với API giả: ai thấy trang, ai đọc được chữ của chương trả phí, mua qua trang thanh toán chung, và
// bố cục (không cuộn ngang, CLS < 0.05) ở 390 / 1243 / 1440 / 1920, sáng và tối. SHOTS=<thư mục> thì chụp ảnh.
const SHOTS = process.env.SHOTS;
const LANDING = "/courses/ewallet/";
// Bài cuối trong chương mẫu: khung mua và nút chương sau chỉ hiện ở bài này.
const LAST_PART = "?part=2";
const COURSE = { code: "COURSE_EWALLET", slug: "ewallet", name: "Khoá học mẫu", priceVnd: 99_000, listPriceVnd: 149_000 };
const PLANS = [
  { code: "PRO_1M", name: "Pro 1 tháng", priceVnd: 49_000, months: 1, tier: "PRO" },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3, tier: "PRO" },
];
const ORDER = { code: "SRMAU01", plan: COURSE.code, planName: COURSE.name, tier: "COURSE", amountVnd: 99_000, regularPriceVnd: 99_000, promo: false, months: 0, days: 0, status: "PENDING", createdAt: "2026-12-13T08:00:00Z", expiresAt: "2099-01-01T00:00:00Z", qrPayload: "00020101021238570010A000000727012700069704220113VQRQAABBCCDD0208QRIBFTTA53037045405990005802VN62110807SRMAU016304ABCD", accountName: "STEELREED", memo: "SRMAU01" };

// next: thấy khoá các khoá trong UNPUBLISHED như đã đăng chương (mock-course.mjs); mọi vai khác thấy các khoá đó chưa có chương nào.
type Role = "guest" | "next" | "member" | "buyer" | "max" | "staff" | "noflag";
type Shop = { order: typeof ORDER | null; owned: boolean; entitlement?: object | null; lifetime?: boolean; courses?: object[] };

async function as(page: Page, baseURL: string, role: Role, shop: Shop = { order: null, owned: false }) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  if (role !== "guest") await page.context().addCookies([{ name: "SESSION", value: role === "noflag" ? "valid-plain" : `valid-course-${role}-1`, url: baseURL }]);
  await page.route("**/api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") calls.push({ method: request.method(), path, body: request.postDataJSON() });
    if (path === "/api/me") return role === "guest" ? route.fulfill({ status: 401, json: {} }) : route.fulfill({ json: { id: 9, email: "member@example.com", name: "Member", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER", features: role === "noflag" ? {} : { course: true } } });
    if (path === "/api/pro/orders" && request.method() === "POST") {
      if (role === "guest") return route.fulfill({ status: 401, json: { error: "unauthenticated" } });
      if (shop.owned) return route.fulfill({ status: 409, json: { error: "course_owned" } });
      shop.order = ORDER;
      return route.fulfill({ json: ORDER });
    }
    // Bấm trước khi biết là khách: nút gửi luôn, API thật trả 401 rồi trang mới đưa đi đăng nhập.
    if (path.endsWith("/join") && role === "guest") return route.fulfill({ status: 401, json: { error: "unauthenticated" } });
    if (path === "/api/pro/status") return route.fulfill({ json: { tier: "MEMBER", bypass: false, entitlement: shop.entitlement ?? null, lifetime: shop.lifetime, request: null, paymentsEnabled: true, autoConfirm: true, plans: PLANS, order: shop.order, course: shop.owned ? null : COURSE, ...(shop.courses ? { courses: shop.courses } : {}) } });
    // Ưu đãi đang chạy tự áp mã của nó; API thật luôn trả danh sách gói.
    if (path.startsWith("/api/pro/vouchers/")) return route.fulfill({ json: { code: path.split("/").pop(), plans: [] } });
    if (path === "/api/pro/plans") return route.fulfill({ json: { plans: PLANS, combo: null, deals: [] } });
    // Giỏ hàng đọc khoá đang bán (HTML dựng lúc build không có giá).
    if (path === "/api/courses/ewallet") return route.fulfill({ json: { slug: "ewallet", title: COURSE.name, plan: COURSE.code, priceVnd: COURSE.priceVnd, listPriceVnd: COURSE.priceVnd } });
    if (path === "/api/me/notifications/unread") return route.fulfill({ json: { unread: 0 } });
    if (path.endsWith("/done")) return route.fulfill({ status: 204 });
    return route.fulfill({ json: path.includes("/pro/orders") ? [] : {} });
  });
  return calls;
}

const html = async (page: Page, path: string) => (await page.request.get(path)).text();

test("Given no launch flag, When a member opens any course page, Then it is a plain 404", async ({ page, baseURL }) => {
  await as(page, baseURL!, "noflag");
  for (const path of [LANDING, `${LANDING}1/`, "/en/courses/ewallet/"]) {
    const response = await page.request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
});

test("Given a visible course, Then unknown course URLs and file variants are 404", async ({ page, baseURL }) => {
  await as(page, baseURL!, "buyer");
  for (const path of ["/courses/other/", "/courses/setup/1/", `${LANDING}0/`, `${LANDING}01/`, `${LANDING}2/index.html`, `${LANDING}2/x/`]) expect((await page.request.get(path)).status(), path).toBe(404);
});

const agree = (page: Page) => page.getByRole("checkbox", { name: /đồng ý/ }).click();
async function placeOrder(page: Page) {
  await agree(page);
  await page.getByRole("button", { name: "Đặt hàng", exact: true }).click();
}

test("Given a guest or a member who has not bought, Then chapter 1 is readable and paid text is nowhere in the response", async ({ page, baseURL, context }) => {
  for (const role of ["guest", "member"] as const) {
    await context.clearCookies();
    await page.unrouteAll();
    await as(page, baseURL!, role);
    expect(await html(page, `${LANDING}1/`)).toContain("Đoạn mở đầu mẫu của chương 1");
    for (const path of [LANDING, `${LANDING}2/`]) expect(await html(page, path), `${role} ${path}`).not.toContain(PAID_TEXT);
    for (const path of [`${LANDING}2/`, `${LANDING}2.rsc`]) expect(await (await page.request.get(path, { headers: { RSC: "1" } })).text(), path).not.toContain(PAID_TEXT);
    await page.goto(`${LANDING}2/`);
    await expect(page.getByRole("heading", { name: "Chương này nằm trong khoá học" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  }
});

test("Given someone who finished the free chapter, Then the next chapters, the price and the buy button are right there, but not for a buyer", async ({ page, baseURL, context }) => {
  await as(page, baseURL!, "member");
  await page.goto(`${LANDING}1/${LAST_PART}`);
  const rest = page.getByRole("region", { name: "Các chương tiếp theo" });
  await expect(rest.getByRole("listitem")).toHaveCount(2);
  await rest.getByRole("link", { name: /Mua 99\.000/ }).click();
  await expect(page).toHaveURL(/\/cart\//);
  await context.clearCookies();
  await page.unrouteAll();
  await as(page, baseURL!, "buyer");
  await page.goto(`${LANDING}1/${LAST_PART}`);
  await expect(page.getByRole("link", { name: /Chương tiếp theo: 2/ })).toBeVisible();
  await expect(rest).toHaveCount(0);
});

for (const role of ["buyer", "max", "staff"] as const)
  test(`Given ${role}, Then a paid chapter opens, private and with its HTML made safe`, async ({ page, baseURL }) => {
    await as(page, baseURL!, role);
    const response = await page.goto(`${LANDING}2/`);
    expect(response!.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByText(PAID_TEXT)).toBeVisible();
    await expect(page.locator(".prose .diagram-scroll > svg").first()).toBeVisible();
    await expect(page.locator(".prose .code-window").first()).toBeVisible();
    // HTML thô trong chữ của chương hiện thành chữ, link javascript: bị bỏ.
    expect(await page.evaluate(() => (window as { __injected?: boolean }).__injected)).toBeUndefined();
    await expect(page.locator(".prose script")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "link lạ" })).toHaveAttribute("href", "#");
    await expect(page.getByRole("link", { name: /Lời giải/ })).toHaveAttribute("href", "/api/courses/ewallet/chapters/2/files/solution");
  });

test("Given a draft chapter, Then only staff see it", async ({ page, baseURL, context }) => {
  await as(page, baseURL!, "buyer");
  await page.goto(LANDING);
  await expect(page.getByText("Chương nháp mẫu")).toHaveCount(0);
  await context.clearCookies();
  await page.unrouteAll();
  await as(page, baseURL!, "staff");
  await page.goto(LANDING);
  await expect(page.getByText("Chương nháp mẫu")).toBeVisible();
});

test("Given a chapter, When the reader moves on, Then one lesson shows at a time and Back returns to it", async ({ page, baseURL }) => {
  await as(page, baseURL!, "buyer");
  await page.goto(`${LANDING}2/`);
  const [first, second] = ["1. Mục mẫu", "2. Mục mẫu thứ hai"].map((name) => page.getByRole("heading", { level: 2, name, exact: true }));
  await expect(page.getByText("Bài 1/2")).toBeVisible();
  await expect(second).toBeHidden();
  await page.getByRole("link", { name: "Tiếp: 2. Mục mẫu thứ hai" }).click();
  await expect(second).toBeInViewport();
  await expect(first).toBeHidden();
  await page.goBack();
  await expect(first).toBeVisible();
  await page.goto(`${LANDING}2/${LAST_PART}`);
  await page.reload();
  await expect(second).toBeVisible();
  await page.goto(`${LANDING}1/#2-mục-mẫu-thứ-hai`);
  await expect(second).toBeVisible();
});

const tree = (page: Page) => page.getByRole("navigation", { name: "Nội dung khoá học" });

test("Given a guest on chapter 1, Then the tree shows every chapter and the lessons of this one, and each lesson opens from it", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto(`${LANDING}1/`);
  await expect(tree(page).getByRole("link", { name: /^1 Chương mẫu một/ })).toHaveAttribute("aria-current", "true");
  await expect(tree(page).getByRole("link", { name: /Chương mẫu ba/ })).toBeVisible();
  await expect(tree(page).getByRole("link", { name: /^1 Mục mẫu \d+ phút/ })).toHaveAttribute("aria-current", "step");
  await expect(page.locator("[data-lesson]:not([hidden])").getByText(/Đọc khoảng \d+ phút/)).toBeVisible();
  await tree(page).getByRole("link", { name: /Mục mẫu thứ hai/ }).click();
  await expect(page).toHaveURL(/\?part=2$/);
  await expect(page.getByRole("heading", { level: 2, name: "2. Mục mẫu thứ hai" })).toBeFocused();
  await expect(page.getByText("Đoạn mẫu giữa hai khối SQL.")).toBeVisible();
  await page.getByRole("link", { name: /^Chương 2: / }).click();
  await expect(page).toHaveURL(/\/courses\/ewallet\/2\/$/);
  await expect(page.getByRole("heading", { name: "Chương này nằm trong khoá học" })).toBeVisible();
});

test("Given lessons read with the next button, Then their marks stay when changing lessons and after a reload, and a jump marks nothing", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto(`${LANDING}1/`);
  const marks = tree(page).getByRole("img", { name: "Đã học" });
  await tree(page).getByRole("link", { name: /Mục mẫu thứ hai/ }).click();
  await expect(page.getByText("Bài 2/2")).toBeVisible();
  await expect(marks).toHaveCount(0);
  await page.getByRole("link", { name: "Bài trước", exact: true }).click();
  await page.getByRole("link", { name: "Tiếp: 2. Mục mẫu thứ hai" }).click();
  await expect(marks).toHaveCount(1);
  await page.reload();
  // Lúc tải lại, Next giữ tạm một bản ẩn của nội dung ngoài khung chính, nên chỉ tìm trong khung chính.
  await expect(page.getByRole("main").getByText("Bài 2/2")).toBeVisible();
  await expect(marks).toHaveCount(1);
  await page.getByRole("link", { name: "Bài liền trước: 1. Mục mẫu" }).click();
  await expect(page.locator("[data-lesson]:not([hidden])").getByText("Đã học")).toBeVisible();
});

test("Given a phone, When the reader opens the lesson list and picks one, Then it opens and the list closes", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await as(page, baseURL!, "buyer");
  await page.goto(`${LANDING}2/`);
  await expect(tree(page)).toBeHidden();
  const sheet = page.getByRole("dialog", { name: "Nội dung khoá học" });
  await expect(async () => {
    await page.getByRole("button", { name: "Danh sách bài" }).click({ timeout: 1_000 });
    await expect(sheet).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await page.waitForTimeout(400);
  await shoot(page, "tree-phone");
  await sheet.getByRole("link", { name: /Mục mẫu thứ hai/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText("Bài 2/2")).toBeVisible();
});

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/${name}-${page.viewportSize()!.width}-${scheme}.png` });
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
}

for (const { width, dpr } of [{ width: 390, dpr: 2 }, { width: 1243, dpr: 1.8 }, { width: 1440, dpr: 1 }, { width: 1920, dpr: 1 }])
  test.describe(`SQL block at ${width}`, () => {
    test.use({ viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: dpr, reducedMotion: width === 390 ? "reduce" : "no-preference" });
    test("Given a guest and a SQL block, Then the query reads as code and nothing heavy loads, until they run it, break it and go back to the original", async ({ page, baseURL }) => {
      test.setTimeout(90_000);
      const heavy: string[] = [];
      page.on("request", (request) => void (/\.(wasm|data)(\?|$)/.test(request.url()) && heavy.push(request.url())));
      await as(page, baseURL!, "guest");
      // Chưa chạy script nào: câu SQL đã nằm trong HTML dưới dạng khối code.
      expect(await html(page, `${LANDING}1/${LAST_PART}`)).toMatch(/class="sql-block"[\s\S]*Đơn theo trạng thái/);
      await page.goto(`${LANDING}1/${LAST_PART}`);
      const block = page.locator("[data-sql-block]").first();
      const run = block.getByRole("button", { name: "Chạy: Đơn theo trạng thái" });
      await expect(run).toBeVisible();
      await expect(block.locator("pre")).toContainText("GROUP BY status");
      await page.waitForTimeout(1_000);
      expect(heavy).toEqual([]);
      await block.scrollIntoViewIfNeeded();
      const before = (await block.boundingBox())!.height;

      await run.click();
      await expect(block.getByRole("columnheader", { name: "so_don" })).toBeVisible({ timeout: 45_000 });
      await expect(block.getByRole("row").nth(1)).toContainText("paid");
      await expect(block.getByText(/^\d+ dòng, \d+ ms$/)).toBeVisible();
      expect(heavy.length).toBeGreaterThan(0);
      expect((await block.boundingBox())!.height - before).toBeLessThan(420);
      await shoot(page, "sql-result");

      // Bấm vào câu SQL là sửa được; ô soạn cao gần bằng khối code nó thay.
      const codeHeight = (await block.locator("pre").boundingBox())!.height;
      await block.locator("pre").click();
      const editor = block.locator(".cm-content");
      await expect(editor).toBeVisible({ timeout: 20_000 });
      expect(Math.abs((await block.locator(".cm-editor").boundingBox())!.height - codeHeight)).toBeLessThan(24);
      await expect(block.getByRole("button", { name: "Về câu gốc" })).toBeDisabled();
      await editor.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText("SELECT status\nFROM orders\nWHERE trang_thai = 'paid'");
      await page.keyboard.press("ControlOrMeta+Enter");
      await expect(block.getByText("Dòng 3, cột 7")).toBeVisible({ timeout: 20_000 });
      await expect(block.locator("[data-why-wrong]")).toContainText("Không có cột này");
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await shoot(page, "sql-error");

      await block.getByRole("button", { name: "Về câu gốc" }).click();
      await expect(editor).toContainText("GROUP BY status");
      await run.click();
      await expect(block.getByRole("columnheader", { name: "so_don" })).toBeVisible({ timeout: 20_000 });
    });
  });

test("Given a SQL block with its own table, Then the setup opens to read, runs before the query, and every run starts from fresh data", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await as(page, baseURL!, "guest");
  await page.goto(`${LANDING}1/${LAST_PART}`);
  const block = page.locator("[data-sql-block]").nth(1);
  const setup = block.locator("details pre");
  await expect(setup).toBeHidden();
  await block.getByText("Dữ liệu thêm, chạy trước câu trên").click();
  await expect(setup).toContainText("CREATE TABLE mau");
  await block.getByRole("button", { name: "Chạy: Bảng thêm của bài" }).click();
  await expect(block.getByRole("cell", { name: "một" })).toBeVisible({ timeout: 45_000 });
  // NULL hiện thành chữ, chuỗi rỗng thì để trống.
  expect(await block.getByRole("row").allInnerTexts()).toEqual(["id\tten", "1\tmột", "2\tNULL", "3\t"]);
  // Khối gập vẫn mở sau khi trang vẽ lại.
  await expect(setup).toBeVisible();
  await block.getByRole("button", { name: "Sửa câu này" }).click();
  const write = async (sql: string) => {
    await block.locator(".cm-content").click({ timeout: 20_000 });
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(sql);
    await block.getByRole("button", { name: "Chạy: Bảng thêm của bài" }).click();
  };
  await write("DELETE FROM mau");
  await expect(block.getByText("Đã xoá 3 dòng")).toBeVisible({ timeout: 20_000 });
  await write("INSERT INTO products (id, category_id, name, price) VALUES (900, 99, 'x', 1)");
  await expect(block.getByText(/ERROR: .*violates foreign key constraint[\s\S]*DETAIL: Key \(category_id\)=\(99\) is not present/)).toBeVisible({ timeout: 20_000 });
  await write("SELECT count(*) AS con_lai FROM mau");
  await expect(block.getByRole("cell", { name: "3", exact: true })).toBeVisible({ timeout: 20_000 });
});

test("Given a SQL block inside a folded answer, When it is opened and run, Then an UPDATE reports how many rows it changed, not an error", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  await as(page, baseURL!, "guest");
  await page.goto(`${LANDING}1/${LAST_PART}`);
  const block = page.locator("details [data-sql-block]");
  const run = block.getByRole("button", { name: "Chạy: Khối trong phần gập" });
  await expect(run).toBeHidden();
  await page.locator("[data-lesson]:not([hidden]) details.deep > summary").click();
  await run.click();
  await expect(block.getByText("Đã sửa 2 dòng")).toBeVisible({ timeout: 45_000 });
  await expect(block.getByText("ERROR")).toHaveCount(0);
  await block.getByRole("button", { name: "Sửa câu này" }).click();
  await expect(block.locator(".cm-content")).toContainText("UPDATE products", { timeout: 20_000 });
});

test("Given a reader, When they mark a chapter done, Then it is saved", async ({ page, baseURL }) => {
  const calls = await as(page, baseURL!, "buyer");
  await page.goto(`${LANDING}2/`);
  await expect(page.getByRole("button", { name: "Đánh dấu đã xong" })).toHaveCount(0);
  await page.getByRole("link", { name: "Tiếp: 2. Mục mẫu thứ hai" }).click();
  await page.getByRole("button", { name: "Đánh dấu đã xong" }).click();
  await expect(page.getByRole("button", { name: "Đã xong, bấm để bỏ" })).toBeVisible();
  expect(calls.find((call) => call.path.endsWith("/chapters/2/done"))).toMatchObject({ method: "PUT", body: { done: true } });
});

test("Given the wallet in the page, When a request is resent, Then only the missing key charges twice", async ({ page, baseURL }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await as(page, baseURL!, "guest");
  await page.goto(LANDING);
  const status = page.getByRole("figure", { name: "Ví" }).getByRole("status");
  // Bấm trước khi trang chạy xong script thì chưa có gì xảy ra: bấm lại.
  await expect(async () => {
    await page.getByRole("button", { name: "Chuyển 50.000đ" }).click();
    await expect(status).toContainText("cộng lại bằng 0", { timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  await page.getByRole("button", { name: "Gửi lại lệnh vừa rồi" }).click();
  await expect(status).toContainText("không ghi thêm dòng nào");
  await page.getByRole("switch", { name: "Khoá idempotency" }).click();
  await page.getByRole("button", { name: "Gửi lại lệnh vừa rồi" }).click();
  await expect(status).toContainText("100.000đ cho một lần chuyển");
});

test("Given a guest, When they press buy, Then they see the whole order and only sign in to place it", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto(LANDING);
  await page.getByRole("link", { name: "Mua 99.000đ" }).first().click();
  await expect(page.locator("[data-cart-total]")).toHaveText("99.000đ");
  await agree(page);
  await page.getByRole("button", { name: "Đăng nhập để đặt hàng" }).click();
  await expect(page).toHaveURL(/\/login\/\?next=%2Fcart%2F%3Fplan%3DCOURSE_EWALLET$/);
});

test("Given a member, When they buy, Then checkout shows the course order without a voucher, and opens the course once paid", async ({ page, baseURL }) => {
  const shop: Shop = { order: null, owned: false };
  const calls = await as(page, baseURL!, "member", shop);
  await page.goto(LANDING);
  await page.getByRole("link", { name: "Mua 99.000đ" }).first().click();
  await placeOrder(page);
  await expect(page.getByRole("radio", { name: /Khoá học mẫu/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Khoá học tự mở sau khoảng 10 giây khi tiền về.")).toBeVisible();
  const orders = calls.filter((call) => call.path === "/api/pro/orders");
  expect(orders.map((call) => call.body)).toEqual([{ plan: "COURSE_EWALLET", locale: "vi" }]);
  shop.order = null;
  shop.owned = true;
  await expect(page.getByRole("heading", { name: "Khoá học đã mở" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Vào khoá học" })).toHaveAttribute("href", LANDING);
});

test("Given two paid courses, When one is paid, Then that one opens although the other is still for sale", async ({ page, baseURL }) => {
  const other = { ...COURSE, code: "COURSE_COMPANY", slug: "enterprise", name: "Khoá học mẫu hai" };
  const shop: Shop = { order: null, owned: false, courses: [other, COURSE] };
  await as(page, baseURL!, "member", shop);
  await page.goto("/me/pro/?plan=COURSE_EWALLET");
  await placeOrder(page);
  await expect(page.getByRole("radio", { name: /Khoá học mẫu\s*99/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("radio", { name: /Khoá học mẫu hai/ })).toHaveAttribute("aria-checked", "false");
  shop.order = null;
  shop.owned = true;
  shop.courses = [other];
  await expect(page.getByRole("link", { name: "Vào khoá học" })).toHaveAttribute("href", LANDING, { timeout: 15_000 });
});

test("Given a course without a published chapter, Then it shows the not-found page and is not in the list, until its first chapter is out", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  // Khung trang gửi đi trước khi API trả lời nên mã vẫn là 200; máy tìm kiếm được báo noindex.
  for (const [slug, title] of [["enterprise", /Spring Boot thực chiến/], ["spring-ai", /Spring AI thực chiến/]] as const) {
    await page.goto(`/courses/${slug}/`);
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  }
  await page.goto("/courses/");
  await expect(page.getByRole("article")).toHaveCount(3);
  await page.context().addCookies([{ name: "SESSION", value: "valid-course-next-1", url: baseURL! }]);
  await page.goto("/courses/");
  await expect(page.getByRole("article")).toHaveCount(8);
  await page.getByRole("link", { name: "Chi tiết: Spring Boot thực chiến" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Spring Boot thực chiến");
  await page.getByRole("button", { name: "Yêu cầu sửa" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đúng. Bản cũ vẫn ghi vào cột customer." })).toBeVisible();
});

test("Given a lifetime Pro member, When they open the course link, Then they can still buy the course", async ({ page, baseURL }) => {
  const shop: Shop = { order: null, owned: false, lifetime: true, entitlement: { source: "PAYMENT", expiresAt: null } };
  const calls = await as(page, baseURL!, "member", shop);
  await page.goto("/me/pro/?plan=COURSE_EWALLET");
  await placeOrder(page);
  await expect(page.getByText("SRMAU01").first()).toBeVisible();
  expect(calls.filter((call) => call.path === "/api/pro/orders")).toHaveLength(1);
});

test("Given a member who came to buy the course, Then the QR block comes before the other plans", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member", { order: null, owned: false });
  await page.goto("/me/pro/?plan=COURSE_EWALLET");
  await placeOrder(page);
  await expect(page.getByRole("heading", { level: 1, name: "Thanh toán khoá học" })).toBeVisible();
  const pay = await page.getByRole("heading", { name: "Quét mã và chuyển khoản" }).boundingBox();
  const others = await page.getByRole("heading", { name: "Hoặc chọn gói khác" }).boundingBox();
  expect(pay!.y).toBeLessThan(others!.y);
  await page.goto("/me/pro/");
  await expect(page.getByRole("heading", { level: 1, name: "Mở khoá Pro" })).toBeVisible();
});

test("Given the course was bought in another tab, When they press buy, Then they are told, not charged", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member", { order: null, owned: true });
  await page.goto(LANDING);
  await page.getByRole("link", { name: "Mua 99.000đ" }).first().click();
  await placeOrder(page);
  await expect(page.getByText("Bạn đã có món này rồi.")).toBeVisible();
});

test("Given the curriculum, When a guest opens a paid chapter, Then they see its lessons and a way to buy, not its text", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto(LANDING);
  const curriculum = page.getByRole("region", { name: "Nội dung các chương" });
  await expect(curriculum.getByRole("link", { name: "Đọc chương 1" })).toBeVisible();
  const paid = curriculum.getByRole("link", { name: "Đọc thử chương 2" });
  await expect(paid).toBeHidden();
  await curriculum.getByText("Chương mẫu hai có tên dài hơn hẳn").click();
  await expect(paid).toBeVisible();
  await expect(curriculum.getByText("Mục mẫu 1 của chương 2")).toBeVisible();
  await curriculum.getByRole("button", { name: "Mở tất cả" }).click();
  await expect(curriculum.getByRole("link", { name: "Đọc thử chương 3" })).toBeVisible();
  await curriculum.getByRole("button", { name: "Thu gọn" }).click();
  await expect(paid).toBeHidden();
});

test("Given a paid chapter, When a guest opens it, Then they read its opening and one question, then the way to buy", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto(`${LANDING}2/`);
  await expect(page.getByText("Phần đọc thử mẫu của chương 2.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "1. Câu phỏng vấn mẫu?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mua 99.000" })).toBeVisible();
});

test("Given the free course, Then joining is one press: a guest signs in first, a member who joined reads it, and nobody sees a price", async ({ page, baseURL, context }) => {
  await as(page, baseURL!, "guest");
  await page.goto("/courses/git/2/");
  await expect(page.getByRole("link", { name: /^Mua \d/ })).toHaveCount(0);
  await pressUntil(page, "Tham gia khoá học", new RegExp(`/login/\\?next=${encodeURIComponent("/courses/git/2/?join=1")}$`));
  await page.goto("/courses/git/");
  await page.getByRole("button", { name: "Nhận", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "300.000đ vẫn bị tính ship" })).toBeVisible();
  await context.clearCookies();
  await page.unrouteAll();
  const calls = await as(page, baseURL!, "member");
  await page.goto("/courses/git/");
  await pressUntil(page, "Tham gia khoá học", /\/courses\/git\/1\/$/);
  // Vừa đăng nhập xong quay lại với ?join=1: tự ghi danh, không phải bấm lần hai.
  await page.goto("/courses/git/2/?join=1");
  await expect(page).toHaveURL(/\/courses\/git\/2\/$/);
  expect(calls.filter((call) => call.path === "/api/courses/git/join" && call.method === "POST")).toHaveLength(2);
  await context.clearCookies();
  await page.unrouteAll();
  await as(page, baseURL!, "buyer");
  await page.goto("/courses/git/2/");
  await expect(page.locator("#main").getByText("Đoạn mở đầu mẫu của chương 2.")).toBeVisible();
});

test("Given the list, Then every course, its price and the setup page are one click away", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto("/courses/");
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByText("Miễn phí", { exact: true })).toHaveCount(2);
  await page.getByRole("link", { name: "Xem hướng dẫn cài đặt" }).click();
  await page.getByRole("tab", { name: "macOS" }).click();
  await expect(page.getByText("brew install git gh")).toBeVisible();
});

test("Given the list on a wide screen, Then three cards share a row, a card opens its course from anywhere, and a paid course goes straight to the cart", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  const cards = page.getByRole("article");
  for (const width of [1243, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/courses/");
    await expect(cards).toHaveCount(3);
    const boxes = await cards.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ top, height }) => [Math.round(top), Math.round(height)].join()));
    expect(new Set(boxes).size, `${width}`).toBe(1);
  }
  await expect(page.getByRole("link", { name: "Thêm vào giỏ" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Thêm vào giỏ" })).toHaveAttribute("href", "/cart/?plan=COURSE_EWALLET");
  const box = (await cards.first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + 150);
  await expect(page).toHaveURL(/\/courses\/[a-z-]+\/$/);
});

test("Given any number of courses from eight to eleven, Then paid courses come first and the grid has no empty cell", async ({ page, baseURL }) => {
  await as(page, baseURL!, "next");
  await page.goto("/courses/");
  const grid = page.getByRole("list").filter({ has: page.getByRole("article") });
  await expect(page.getByRole("article")).toHaveCount(8);
  const isPaid = await page.getByRole("article").evaluateAll((cards) => cards.map((card) => !!card.querySelector('a[href*="/cart/"]')));
  expect(isPaid).toEqual([true, true, true, true, true, true, false, false]);
  for (let count = 8; count <= 11; count++) {
    if (count > 8) await grid.evaluate((list) => list.insertBefore(list.children[1].cloneNode(true), list.children[2]));
    for (const width of [820, 1243, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      // Khung trang co giãn theo chuyển động của menu trái khi đổi bề ngang, nên hỏi lại tới khi đứng yên.
      const layout = () => grid.evaluate((list) => ({ columns: getComputedStyle(list).gridTemplateColumns.split(" ").length, gap: Math.round(list.getBoundingClientRect().right - list.lastElementChild!.getBoundingClientRect().right) }));
      await expect.poll(layout, { message: `${count} courses at ${width}` }).toEqual({ columns: width === 820 ? 2 : 3, gap: 0 });
      if (SHOTS && width !== 820) await page.screenshot({ path: `${SHOTS}/list-${count}-${width}.png`, fullPage: true });
    }
  }
});

test("Given the English page, Then it says the chapters are Vietnamese only", async ({ page, baseURL }) => {
  await as(page, baseURL!, "guest");
  await page.goto("/en/courses/ewallet/");
  await expect(page.getByText("The chapters are written in Vietnamese only.")).toBeVisible();
});

test("Given the plans page, Then the course block shows only with the flag before launch", async ({ page, baseURL }) => {
  await as(page, baseURL!, "member");
  await page.goto("/pro/");
  await expect(page.getByRole("link", { name: "Xem khoá học" })).toHaveAttribute("href", LANDING);
});

// Bấm trước khi trang hydrate xong thì cú bấm mất: bấm lại tới khi trang chuyển.
async function pressUntil(page: Page, name: string, url: RegExp) {
  await expect(async () => {
    if (!url.test(page.url())) await page.getByRole("main").getByRole("button", { name }).first().click({ timeout: 1_000 });
    await expect(page).toHaveURL(url, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

const VIEWS = [
  { name: "index", role: "guest", path: "/courses/" },
  { name: "index-next", role: "next", path: "/courses/" },
  { name: "landing-enterprise", role: "next", path: "/courses/enterprise/" },
  { name: "landing-enterprise-en", role: "next", path: "/en/courses/enterprise/" },
  { name: "landing-sql", role: "next", path: "/courses/sql/" },
  { name: "landing-sql-en", role: "next", path: "/en/courses/sql/" },
  { name: "landing-security", role: "next", path: "/courses/security/" },
  { name: "landing-security-en", role: "next", path: "/en/courses/security/" },
  { name: "landing-kafka", role: "next", path: "/courses/kafka-redis/" },
  { name: "landing-kafka-en", role: "next", path: "/en/courses/kafka-redis/" },
  { name: "landing-spring-ai", role: "next", path: "/courses/spring-ai/" },
  { name: "landing-spring-ai-en", role: "next", path: "/en/courses/spring-ai/" },
  { name: "setup", role: "guest", path: "/courses/setup/" },
  { name: "git-guest", role: "guest", path: "/courses/git/" },
  { name: "git-joined", role: "buyer", path: "/courses/git/" },
  { name: "git-locked", role: "guest", path: "/courses/git/2/" },
  { name: "landing-guest", role: "guest", path: LANDING },
  { name: "landing-buyer", role: "buyer", path: LANDING },
  { name: "landing-max-en", role: "max", path: "/en/courses/ewallet/" },
  { name: "chapter", role: "buyer", path: `${LANDING}2/` },
  { name: "lesson", role: "buyer", path: `${LANDING}2/${LAST_PART}` },
  { name: "free-end", role: "member", path: `${LANDING}1/${LAST_PART}` },
  { name: "locked", role: "member", path: `${LANDING}2/` },
  { name: "checkout", role: "member", path: "/me/pro/?plan=COURSE_EWALLET" },
] as const;
for (const { width, dpr } of [{ width: 390, dpr: 2 }, { width: 1243, dpr: 1.8 }, { width: 1440, dpr: 1 }, { width: 1920, dpr: 1 }])
  for (const theme of ["light", "dark"] as const)
    test(`layout ${width} ${theme}: no horizontal scroll, CLS < 0.05`, async ({ browser, baseURL }) => {
      test.setTimeout(120_000);
      for (const view of VIEWS) {
        const context = await browser.newContext({ baseURL, viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: dpr, locale: "vi-VN" });
        const page = await context.newPage();
        await as(page, baseURL!, view.role);
        await page.addInitScript((value) => {
          localStorage.setItem("theme", value);
          const state = window as unknown as { __cls: number };
          state.__cls = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!entry.hadRecentInput) state.__cls += entry.value;
          }).observe({ type: "layout-shift", buffered: true });
        }, theme);
        await page.goto(view.path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForTimeout(view.name.startsWith("landing") ? 4_200 : 1_200);
        const { overflow, cls } = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, cls: (window as unknown as { __cls: number }).__cls }));
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${view.name}-${width}-${theme}.png`, fullPage: true });
        expect(overflow, `${view.name} overflow`).toBeLessThanOrEqual(0);
        expect(cls, `${view.name} CLS`).toBeLessThan(0.05);
        await context.close();
      }
    });
