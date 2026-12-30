import { expect, test, type Page, type Route } from "@playwright/test";

// "Chạy từng dòng" cho code của người học (/practice/trace/). API giả: /api/trace/* trả một dấu vết nhỏ, như sandbox trả.
const SHOTS = process.env.SHOTS;
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: status === 200 || status === 202 ? "application/json" : "application/problem+json", body: JSON.stringify(body) });
const trace = {
  trace: 1,
  status: "done",
  file: "Main.java",
  steps: [
    { l: 2, d: 1, m: "main", v: [] },
    { l: 3, d: 1, v: [["tong", "0"]] },
    { l: 4, d: 1, v: [["tong", "0"], ["i", "1"]] },
    { l: 3, d: 1, v: [["tong", "1"], ["i", "1"]] },
    { l: 6, d: 1, v: [["tong", "6"]] },
    { l: 7, d: 1, o: "6\n" },
    { l: 0, d: 0, k: "e" },
  ],
};

type Mock = { member: boolean; result?: unknown; startStatus?: number; calls: { path: string; body?: unknown }[] };
async function mock(page: Page, baseURL: string, options: Partial<Mock> = {}) {
  const state: Mock = { member: true, calls: [], ...options };
  if (state.member) await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  let polls = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    const quota = { limit: 5, used: 1 + state.calls.filter((call) => call.path === "/trace/runs").length, remaining: 4 - state.calls.filter((call) => call.path === "/trace/runs").length };
    if (path === "/me") return state.member ? json(route, { id: 7, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "FREE", features: {} }) : json(route, { error: "unauthenticated" }, 401);
    if (path === "/trace/quota") return json(route, quota);
    if (path === "/trace/runs" && route.request().method() === "POST") {
      state.calls.push({ path, body: route.request().postDataJSON() });
      if (state.startStatus === 403) return json(route, { error: "pro_required", status: 403 }, 403);
      polls = 0;
      return json(route, { id: "run-1", status: "QUEUED", queuePosition: 1, quota }, 202);
    }
    if (path === "/trace/runs/run-1") return ++polls < 2 ? json(route, { id: "run-1", status: "RUNNING", queuePosition: 0, quota }) : json(route, { id: "run-1", status: "DONE", queuePosition: 0, trace: state.result ?? trace, quota });
    return json(route, {});
  });
  return state;
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const say = (page: Page) => page.locator(".ts-say");

test("Given a guest, When stepping through the ready-made examples, Then every step explains itself and running own code asks for an account", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mock(page, baseURL!, { member: false });
  await page.goto("/practice/trace/");
  await expect(page.getByRole("heading", { level: 1, name: "Chạy từng dòng code của bạn" })).toBeVisible();
  await expect(page.locator(".cm-content")).toContainText("tong = tong + i");
  await expect(say(page)).toHaveText("Bắt đầu chạy main. Sắp chạy dòng 3.");
  await expect(page.locator(".cm-trace-current")).toContainText("int tong = 0");

  const next = page.getByRole("button", { name: "Bước sau" });
  await next.click();
  await expect(say(page)).toHaveText("Tạo biến tong = 0. Sắp chạy dòng 4.");
  await next.click();
  await next.click();
  await expect(say(page)).toHaveText("tong đổi từ 0 thành 1. Sắp chạy dòng 4.");
  await expect(page.locator(".tm-row dd[data-changed]")).toHaveText("1");
  await expect(page.locator(".cm-trace-done")).toContainText("tong = tong + i");

  // Phím mũi tên đi từng bước khi đang ở bảng bước.
  await page.locator(".ts-memory").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(say(page)).toHaveText("Tạo biến i = 1. Sắp chạy dòng 5.");

  // Ví dụ khác: đệ quy mở thêm ngăn stack, hai biến cùng một object có chung số #.
  await page.getByRole("button", { name: "Đệ quy" }).click();
  await expect(page.locator(".cm-content")).toContainText("giaiThua(n - 1)");
  for (let i = 0; i < 4; i++) await next.click();
  await expect(page.locator(".tm-box .tm-name", { hasText: "giaiThua" }).first()).toBeVisible();
  await expect(page.locator(".tm-box", { hasText: "main" }).first()).toContainText("chờ ở dòng 10");
  await page.getByRole("button", { name: "Hai biến, một object" }).click();
  await page.locator(".ts-range").fill("9");
  await expect(page.locator(".tm-row", { hasText: "banSao" }).locator(".tm-ref")).toHaveText("#1");
  await expect(page.locator(".tm-row", { hasText: /^an/ }).locator(".tm-ref")).toHaveText("#1");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/trace-1440-alias.png` });

  await page.getByRole("button", { name: "Chạy lại" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập để chạy code của bạn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tạo tài khoản miễn phí" })).toHaveAttribute("href", /\/signup\/\?next=%2Fpractice%2Ftrace%2F/);
});

test("Given a member, When they run their own code, Then the steps of that run appear and the quota line updates", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1243, height: 800 });
  const state = await mock(page, baseURL!);
  await page.goto("/practice/trace/");
  await page.getByRole("button", { name: "Code của bạn" }).click();
  await expect(page.locator(".cm-content")).toContainText("void main()");
  await expect(say(page)).toHaveText("Bấm «Chạy từng dòng» để xem biến và object của chương trình ở đây.");
  await expect(page.getByRole("button", { name: "Bước sau" })).toBeDisabled();

  await page.getByRole("button", { name: "Chạy từng dòng" }).click();
  await expect(say(page)).toHaveText("Bắt đầu chạy main. Sắp chạy dòng 2.");
  expect(state.calls[0].body).toMatchObject({ source: expect.stringContaining("void main()"), stdin: "" });
  await expect(page.locator(".ts-foot")).toContainText("Còn 3 lượt chạy hôm nay");
  await page.locator(".ts-range").fill("6");
  await expect(say(page)).toHaveText("Chương trình kết thúc.");
  await expect(page.locator(".ts-out pre")).toHaveText("6");
  await expect(page.getByRole("button", { name: "Xem lại từ đầu" })).toBeVisible();

  // Sửa code: bảng bước của code cũ tắt cho tới khi chạy lại.
  await page.locator(".cm-content").click();
  await page.keyboard.type("// thu");
  await expect(say(page)).toHaveText("Code đã sửa. Chạy lại để xem các bước của code mới.");
  await expect(page.locator(".cm-trace-current")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bước sau" })).toBeDisabled();
  expect(await noSideScroll(page)).toBe(true);
});

test("Given code that does not compile or a used-up quota, When running, Then the page says what to do next", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await mock(page, baseURL!, { result: { trace: 1, status: "compile", file: "Main.java", steps: [], errors: [{ line: 3, column: 9, message: "incompatible types: String cannot be converted to int" }] } });
  await page.goto("/practice/trace/");
  await page.getByRole("button", { name: "Code của bạn" }).click();
  await page.getByRole("button", { name: "Chạy từng dòng" }).click();
  await expect(say(page)).toHaveText("Code chưa biên dịch được. Sửa lỗi rồi chạy lại.");
  await expect(page.locator(".ts-errors button")).toContainText("Dòng 3");
  await expect(page.locator(".ts-errors button")).toContainText("incompatible types");

  state.startStatus = 403;
  await page.getByRole("button", { name: "Chạy lại" }).click();
  await expect(page.locator(".ts-state")).toContainText("Bạn đã dùng hết 5 lượt chạy từng dòng trong 24 giờ qua");
  await expect(page.getByRole("link", { name: "Xem gói Pro" })).toHaveAttribute("href", "/pro/");
});

for (const [width, height, scheme] of [[390, 844, "light"], [390, 844, "dark"], [1243, 800, "light"], [1920, 1080, "dark"]] as const) {
  test(`Given a ${width}px ${scheme} screen, When stepping, Then nothing scrolls sideways and the controls stay where they are`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((theme) => window.localStorage.setItem("theme", theme), scheme);
    await mock(page, baseURL!, { member: false });
    await page.goto("/practice/trace/");
    await page.getByRole("button", { name: "Sắp xếp mảng" }).click();
    const next = page.getByRole("button", { name: "Bước sau" });
    await expect(next).toBeEnabled();
    await expect(page.locator(".cm-trace-current")).toHaveCount(1);
    const top = async () => Math.round((await next.boundingBox())!.y + (await page.evaluate(() => window.scrollY)));
    const before = await top();
    for (let i = 0; i < 12; i++) await next.click();
    await expect(page.locator(".tm-cells li").first()).toBeVisible();
    expect(await top()).toBe(before);
    expect(await noSideScroll(page)).toBe(true);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/trace-${width}-${scheme}.png`, fullPage: width < 500 });
  });
}
