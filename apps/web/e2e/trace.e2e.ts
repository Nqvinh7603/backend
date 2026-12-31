import { expect, test, type Page, type Route } from "@playwright/test";

// "Chạy từng dòng" cho code của người học (/practice/trace/). API giả: /api/trace/* trả một dấu vết nhỏ, như sandbox trả.
const SHOTS = process.env.SHOTS;
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: status === 200 || status === 202 ? "application/json" : "application/problem+json", body: JSON.stringify(body) });
const trace = {
  trace: 1,
  status: "done",
  file: "Main.java",
  steps: [
    { l: 2, c: [3, 16], d: 1, m: "main()", v: [] },
    { l: 3, c: [8, 17], d: 1, n: ["tong"], u: [["tong", "0"]] },
    { l: 3, c: [19, 25], d: 1, n: ["tong", "i"], u: [["i", "1"]] },
    { l: 4, d: 1 },
    { l: 3, c: [27, 30], d: 1, u: [["tong", "1"]] },
    { l: 6, d: 1, n: ["tong"], u: [["tong", "6"]] },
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
    const runs = state.calls.filter((call) => call.path === "/trace/runs").length;
    const quota = { limit: 5, used: 1 + runs, remaining: 4 - runs };
    if (path === "/me") return state.member ? json(route, { id: 7, email: "member@example.com", name: "Thành viên", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "FREE", features: {} }) : json(route, { error: "unauthenticated" }, 401);
    if (path === "/trace/quota") return json(route, quota);
    if (path === "/trace/runs" && route.request().method() === "POST") {
      state.calls.push({ path, body: route.request().postDataJSON() });
      if (state.startStatus === 403) return json(route, { error: "pro_required", status: 403 }, 403);
      polls = 0;
      return json(route, { id: "run-1", status: "QUEUED", queuePosition: 1, quota: { ...quota, used: quota.used + 1, remaining: quota.remaining - 1 } }, 202);
    }
    if (path === "/trace/runs/run-1") return ++polls < 2 ? json(route, { id: "run-1", status: "RUNNING", queuePosition: 0, quota }) : json(route, { id: "run-1", status: "DONE", queuePosition: 0, trace: state.result ?? trace, quota });
    return json(route, {});
  });
  return state;
}

// Trang đã sẵn sàng nhận bấm khi editor (tải sau khi React gắn xong) đã hiện.
async function open(page: Page, path = "/practice/trace/") {
  await page.goto(path);
  await expect(page.locator(".cm-content")).toBeVisible();
}
const say = (page: Page) => page.locator(".ts-say");
const sideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shot = async (page: Page, name: string, fullPage = false) => SHOTS && (await page.screenshot({ path: `${SHOTS}/trace-${name}.png`, fullPage }));

test("Given a guest, When stepping through the ready-made examples, Then every step explains itself and running own code asks for an account", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await mock(page, baseURL!, { member: false });
  await open(page);
  await expect(page.getByRole("heading", { level: 1, name: "Chạy từng dòng code của bạn" })).toBeVisible();
  await expect(page.locator(".cm-content")).toContainText("tong = tong + i");
  await expect(say(page)).toHaveText("Bắt đầu chạy main(). Sắp chạy dòng 3.");
  await expect(page.locator(".cm-trace-current")).toContainText("int tong = 0");

  // Đầu vòng for có ba phần chạy vào ba lúc khác nhau: câu mô tả nói rõ phần nào, và đúng phần đó được tô trên dòng.
  const next = page.getByRole("button", { name: "Bước sau" });
  await next.click();
  await expect(say(page)).toHaveText("Tạo biến tong = 0. Sắp chạy int i = 1 ở dòng 4.");
  await expect(page.locator(".cm-trace-part")).toHaveText("int i = 1");
  await next.click();
  await expect(say(page)).toHaveText("Tạo biến i = 1. Sắp chạy i <= 4 ở dòng 4.");
  await expect(page.locator(".cm-trace-part")).toHaveText("i <= 4");
  await next.click();
  await next.click();
  await expect(say(page)).toHaveText("tong đổi từ 0 thành 1. Sắp chạy i++ ở dòng 4.");
  await expect(page.locator(".tm-row dd[data-changed]")).toHaveText("1");
  await expect(page.locator(".cm-trace-done")).toContainText("tong = tong + i");
  await expect(page.locator(".cm-lineNumbers .cm-trace-gutter")).toHaveText("4");
  await shot(page, "1440-loop");

  // Phím mũi tên đi từng bước khi đang ở bảng bước.
  await page.locator(".ts-memory").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(say(page)).toHaveText("Sắp chạy dòng 5.");

  // Ví dụ khác: đệ quy mở thêm ngăn stack, hai biến cùng một object có chung số #.
  await page.getByRole("button", { name: "Đệ quy" }).click();
  await expect(page.locator(".cm-content")).toContainText("giaiThua(n - 1)");
  for (let i = 0; i < 4; i++) await next.click();
  await expect(page.locator(".tm-box .tm-name", { hasText: "giaiThua()" })).toHaveCount(2);
  await expect(page.locator(".tm-box", { hasText: "main()" }).first()).toContainText("chờ ở dòng 10");
  await shot(page, "1440-recursion");
  await page.getByRole("button", { name: "Hai biến, một object" }).click();
  await page.locator(".ts-range").fill("7");
  await expect(say(page)).toHaveText("SinhVien #1: diem đổi từ 7 thành 10. Sắp chạy dòng 16.");
  await expect(page.locator(".tm-row", { hasText: "banSao" }).locator(".tm-ref")).toHaveText("#1");
  await expect(page.locator(".tm-row", { hasText: /^an/ }).locator(".tm-ref")).toHaveText("#1");
  await shot(page, "1440-alias");

  // Ví dụ chưa sửa: "Chạy lại" xem lại từ đầu bằng dấu vết đã ghi, không gọi máy chủ và không đòi đăng nhập.
  await page.getByRole("button", { name: "Chạy lại" }).click();
  await expect(say(page)).toHaveText("Bắt đầu chạy main(). Sắp chạy dòng 13.");
  expect(state.calls).toHaveLength(0);

  // Code tự viết thì cần tài khoản.
  await page.getByRole("button", { name: "Code của bạn" }).click();
  await expect(page.locator(".cm-content")).toContainText("void main()");
  await page.getByRole("button", { name: "Chạy từng dòng" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập để chạy code của bạn" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tạo tài khoản miễn phí" })).toHaveAttribute("href", /\/signup\/\?next=%2Fpractice%2Ftrace%2F/);
  await shot(page, "1440-guest");
  expect(state.calls).toHaveLength(0);
});

test("Given a member, When they run their own code, Then the steps of that run appear and the quota line updates", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1243, height: 800 });
  const state = await mock(page, baseURL!);
  await open(page);
  await page.getByRole("button", { name: "Code của bạn" }).click();
  await expect(page.locator(".cm-content")).toContainText("void main()");
  await expect(say(page)).toHaveText("Bấm «Chạy từng dòng» để xem biến và object của chương trình ở đây.");
  await expect(page.getByRole("button", { name: "Bước sau" })).toBeDisabled();
  await shot(page, "1243-idle");

  await page.getByRole("button", { name: "Chạy từng dòng" }).click();
  await expect(say(page)).toHaveText("Bắt đầu chạy main(). Sắp chạy dòng 2.");
  expect(state.calls[0].body).toMatchObject({ source: expect.stringContaining("void main()"), stdin: "" });
  await expect(page.locator(".ts-extra")).toContainText("Còn 3 lượt chạy hôm nay");
  await page.locator(".ts-range").fill("7");
  await expect(say(page)).toHaveText("Chương trình kết thúc.");
  await expect(page.locator(".ts-out pre")).toHaveText("6");
  await expect(page.getByRole("button", { name: "Xem lại từ đầu" })).toBeVisible();

  // Sửa code: bảng bước của code cũ tắt cho tới khi chạy lại.
  await page.locator(".cm-content").click();
  await page.keyboard.type("// thu");
  await expect(say(page)).toHaveText("Code đã sửa. Chạy lại để xem các bước của code mới.");
  await expect(page.locator(".cm-trace-current")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bước sau" })).toBeDisabled();
  expect(await sideScroll(page)).toBe(0);
});

test("Given code that does not compile or a used-up quota, When running, Then the page says what to do next", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = await mock(page, baseURL!, { result: { trace: 1, status: "compile", file: "Main.java", steps: [], errors: [{ line: 3, column: 9, message: "incompatible types: String cannot be converted to int" }] } });
  await open(page);
  await page.getByRole("button", { name: "Code của bạn" }).click();
  await page.getByRole("button", { name: "Chạy từng dòng" }).click();
  await expect(say(page)).toHaveText("Code chưa biên dịch được. Sửa lỗi rồi chạy lại.");
  await expect(page.locator(".ts-errors button")).toContainText("Dòng 3");
  await expect(page.locator(".ts-errors button")).toContainText("incompatible types");
  await shot(page, "1440-compile");

  state.startStatus = 403;
  await page.getByRole("button", { name: "Chạy lại" }).click();
  await expect(page.locator(".ts-state")).toContainText("Bạn đã dùng hết 5 lượt chạy từng dòng trong 24 giờ qua");
  await expect(page.getByRole("link", { name: "Xem gói Pro" })).toHaveAttribute("href", "/pro/");
});

test("Given the English page, When stepping, Then the sentences and labels are English", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mock(page, baseURL!, { member: false });
  await open(page, "/en/practice/trace/");
  await expect(page.getByRole("heading", { level: 1, name: "Step through your own code" })).toBeVisible();
  await expect(say(page)).toHaveText("main() starts. Line 3 runs next.");
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(say(page)).toHaveText("New variable sum = 0. int i = 1 on line 4 runs next.");
  await shot(page, "1440-en");
});

for (const [width, height, scheme] of [[390, 844, "light"], [390, 844, "dark"], [1243, 800, "light"], [1920, 1080, "dark"]] as const) {
  test(`Given a ${width}px ${scheme} screen, When stepping, Then nothing scrolls, nothing moves and nothing covers the controls`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((theme) => window.localStorage.setItem("theme", theme), scheme);
    await mock(page, baseURL!, { member: false });
    await open(page);
    await page.getByRole("button", { name: "Sắp xếp mảng" }).click();
    const next = page.getByRole("button", { name: "Bước sau" });
    await expect(next).toBeEnabled();
    await expect(page.locator(".cm-trace-current")).toHaveCount(1);
    // Đưa bảng bước vào màn hình như người dùng sẽ làm, rồi bấm qua nhiều bước: trang không tự cuộn, nút không xê dịch.
    await page.locator(".ts-panel").scrollIntoViewIfNeeded();
    const place = async () => ({ y: Math.round((await next.boundingBox())!.y), scroll: await page.evaluate(() => Math.round(window.scrollY)) });
    const before = await place();
    for (let i = 0; i < 22; i++) await next.click();
    await expect(page.locator(".tm-cells li").first()).toBeVisible();
    expect(await place()).toEqual(before);
    expect(await sideScroll(page)).toBe(0);
    // Dòng sắp chạy vẫn nằm trong khung editor (editor tự cuộn bên trong).
    const line = (await page.locator(".cm-trace-current").boundingBox())!;
    const frame = (await page.locator(".ts-editor").boundingBox())!;
    expect(line.y).toBeGreaterThanOrEqual(frame.y - 1);
    expect(line.y + line.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
    // Không nút nổi nào (Otto, báo lỗi) nằm đè lên thanh điều khiển.
    for (const control of [next, page.getByRole("button", { name: "Bước trước" }), page.locator(".ts-count")]) {
      const box = (await control.boundingBox())!;
      const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".ts-bar") !== null, [box.x + box.width / 2, box.y + box.height / 2]);
      expect(onTop).toBe(true);
    }
    await shot(page, `${width}-${scheme}`);
  });
}
