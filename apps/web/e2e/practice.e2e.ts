import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

// Luyện code với API giả: danh sách trên /project/ (lọc, trạng thái), trang bài sửa code AI (lời AI, gợi ý mở dần,
// lời giải khoá → mở sau 3 lần nộp chưa đạt). Đề và code mẫu đọc thẳng từ thư mục bài tập của API.
// SHOTS=<thư mục> thì chụp thêm ảnh ở 1440, 1920 (sidebar thu gọn) và 390.
const EXERCISES = path.join(__dirname, "../../api/src/main/resources/exercises");
const SLUG = "sua-ai-phan-trang-lech-mot";
const SHOTS = process.env.SHOTS;

const props = (slug: string) => Object.fromEntries(fs.readFileSync(path.join(EXERCISES, slug, "exercise.properties"), "utf8").split("\n").filter((line) => line && !line.startsWith("#")).map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
const slugs = fs.readdirSync(EXERCISES).filter((name) => fs.existsSync(path.join(EXERCISES, name, "exercise.properties")));

type Progress = { solved: boolean; attempted: boolean; runs: number; submits: number; failedSubmits: number; failedSubmitsToUnlock: number; solutionUnlocked: boolean };
const progress = (patch: Partial<Progress> = {}): Progress => ({ solved: false, attempted: false, runs: 0, submits: 0, failedSubmits: 0, failedSubmitsToUnlock: 3, solutionUnlocked: false, ...patch });

async function mock(page: Page, baseURL: string) {
  const state = { failed: 0, solutionRequests: 0 };
  const status: Record<string, Partial<Progress>> = { "sua-ai-hashmap-key-thieu-hashcode": { solved: true, attempted: true, submits: 1 }, "sua-ai-bigdecimal-equals": { attempted: true, runs: 2 } };
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  const json = (route: Route, body: unknown, code = 200) => route.fulfill({ status: code, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace(/^\/api/, "");
    const method = route.request().method();
    if (p === "/me") return json(route, { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "MEMBER" });
    if (p === "/code/exercises")
      return json(route, slugs.map((slug) => { const meta = props(slug); return { slug, title: meta["title.vi"], kind: meta.kind ?? "write", difficulty: meta.difficulty, minutes: Number(meta.minutes), topic: meta.topic, access: meta.access, lab: meta.lab ?? null, solved: Boolean(status[slug]?.solved), progress: progress(status[slug]) }; }));
    if (p === `/code/exercises/${SLUG}/solution`) {
      state.solutionRequests++;
      return state.failed >= 3 ? json(route, { slug: SLUG, source: fs.readFileSync(path.join(EXERCISES, SLUG, "solution/Main.java"), "utf8") }) : json(route, { error: "solution_locked" }, 403);
    }
    if (p === `/code/exercises/${SLUG}`) {
      const meta = props(SLUG);
      const read = (file: string) => fs.readFileSync(path.join(EXERCISES, SLUG, file), "utf8");
      return json(route, {
        slug: SLUG, title: meta["title.vi"], statement: read("statement.vi.md"), starter: read("Main.java"),
        examples: [1, 2].map((n) => ({ input: read(`examples/${n}.in`), output: read(`examples/${n}.out`) })), hiddenTests: 3, timeLimitMs: 3000, memoryMb: 128, solved: false,
        kind: "fix-ai", difficulty: meta.difficulty, minutes: Number(meta.minutes), topic: meta.topic, access: "free", lab: null, aiClaim: meta["aiClaim.vi"],
        hints: [1, 2, 3].map((n) => meta[`hint.${n}.vi`]), progress: progress({ attempted: state.failed > 0, submits: state.failed, failedSubmits: state.failed, solutionUnlocked: state.failed >= 3 }), canRun: true,
      });
    }
    if (p === "/code/runs" && method === "POST") {
      state.failed++;
      return json(route, { id: `r${state.failed}`, exercise: SLUG, mode: "SUBMIT", status: "DONE", queuePosition: 0, error: null, notes: Object.fromEntries([1, 2, 3].map((n) => [n + 1, { vi: props(SLUG)[`hiddenNote.${n}.vi`], en: props(SLUG)[`hiddenNote.${n}.en`] }])), result: { compiled: true, diagnostics: [], compileOutput: "", passed: 2, total: 5, accepted: false, tests: [0, 1, 2, 3, 4].map((index) => ({ index, hidden: index > 1, verdict: index > 1 ? "WRONG_ANSWER" : "PASSED", timeMs: 120, memoryKb: 30000, input: null, expected: null, stdout: null, stderr: null })) } }, 202);
    }
    if (p.startsWith("/progress") || p.startsWith("/me/") || p.startsWith("/pro/")) return json(route, {});
    return json(route, {});
  });
  return state;
}

async function shoot(page: Page, name: string, width: number, collapsed = false, after?: () => Promise<void>) {
  if (!SHOTS) return;
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
  await page.evaluate((value) => localStorage.setItem("sidebar", value), collapsed ? "collapsed" : "open");
  await page.reload();
  await page.waitForLoadState("networkidle");
  await after?.();
  await page.screenshot({ path: path.join(SHOTS, `${name}-${width}${collapsed ? "-collapsed" : ""}.png`), fullPage: true });
}

test("Given the catalog, When filtering by kind and status from the Filters popover, Then rows and counts follow, chips remove one filter and the URL keeps the filter", async ({ page, baseURL }) => {
  await mock(page, baseURL!);
  await page.goto("/project/");
  const practice = page.getByRole("region", { name: "Luyện code" });
  await expect(page.getByRole("heading", { level: 1, name: "Bài tập code và dự án" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Bài tập MiniWallet" })).toBeAttached();
  // Không qua cổng nào: thẻ loại bài dẫn tới mục trên cùng trang.
  await expect(page.getByRole("navigation", { name: "Loại bài tập" }).getByRole("link", { name: "Bài tập MiniWallet", exact: true })).toHaveAttribute("href", "#miniwallet");
  await expect(practice.getByText(`Đã xong 1/${slugs.length}`)).toBeVisible();
  // Từ 14/12/2026 bài tiếp theo nằm trong dải đầu trang (HubHero, cùng section với tên trang); trước đó (13/12) là khối riêng đứng đầu: nút vào bài thấy ngay khi mở trang (1440×900, sidebar mở).
  await page.setViewportSize({ width: 1440, height: 900 });
  const action = page.locator('section[aria-labelledby="hub-title"]:visible').getByRole("link", { name: /Làm tiếp|Bắt đầu/ });
  expect((await action.boundingBox())!.y + 40).toBeLessThanOrEqual(900);

  const pick = async (...options: string[]) => {
    await practice.getByRole("button", { name: /^Bộ lọc/ }).click();
    const dialog = page.getByRole("dialog");
    for (const option of options) await dialog.getByText(option, { exact: true }).click();
    await dialog.getByRole("button", { name: "Áp dụng" }).click();
  };
  await pick("Sửa code AI");
  await expect(page).toHaveURL(/kind=fix-ai/);
  const fixAi = slugs.filter((slug) => props(slug).kind === "fix-ai").length;
  await expect(practice.getByRole("listitem")).toHaveCount(fixAi);
  await expect(practice.getByText(`Hiển thị ${fixAi}/${slugs.length} bài`).first()).toBeAttached();
  await expect(practice.getByRole("button", { name: /^Bộ lọc/ })).toContainText("1");
  await pick("Đang làm");
  await expect(practice.getByRole("listitem")).toHaveCount(1);
  await expect(practice.getByRole("listitem").first()).toContainText("BigDecimal");
  await practice.getByRole("button", { name: "Bỏ lọc Đang làm" }).click();
  await expect(practice.getByRole("listitem")).toHaveCount(fixAi);
  await practice.getByRole("button", { name: "Xoá bộ lọc" }).click();
  await expect(practice.getByRole("listitem")).toHaveCount(slugs.length);
  await practice.getByRole("group", { name: "Tiến độ theo độ khó" }).getByRole("button", { name: /^Khó/ }).click();
  await expect(page).toHaveURL(/difficulty=hard/);
  await expect(practice.getByRole("listitem")).toHaveCount(slugs.filter((slug) => props(slug).difficulty === "hard").length);
  await practice.getByRole("searchbox").fill("khong-co-bai-nao");
  await expect(practice.getByText("Không có bài nào khớp bộ lọc.")).toBeVisible();
  await practice.getByRole("button", { name: "Xoá bộ lọc" }).click();
  await page.getByRole("link", { name: /^SQL/ }).click();
  await expect(page).toHaveURL(/track=sql/);
  await expect(practice.locator('a[href*="/practice/sql/"]').first()).toBeVisible();
  await page.getByRole("link", { name: /^Java/ }).click();
  await expect(practice.getByRole("listitem")).toHaveCount(slugs.length);
  await shoot(page, "project", 1440);
  await shoot(page, "project", 1920, true);
  await shoot(page, "project", 390);
});

test("Given a member with one exercise in progress, When opening Bài tập wide or narrow, Then the hero continues that exercise, the code card shows progress and grading is collapsed", async ({ page, baseURL }) => {
  await mock(page, baseURL!);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/project/");
  const hero = page.locator('section[aria-labelledby="hub-title"]:visible');
  await expect(hero).toContainText("Đang làm");
  await expect(hero.getByRole("link", { name: /Làm tiếp/ })).toHaveAttribute("href", "/practice/sua-ai-bigdecimal-equals/");
  const codeCard = page.locator('[data-kind="code"]');
  await expect(codeCard).toContainText(/Đã xong 1\/\d+/);
  const grading = page.locator("details").filter({ hasText: "Cách chấm bài" });
  await expect(grading).toBeVisible();
  await expect(grading.getByRole("listitem").first()).toBeHidden();
  await grading.getByText("Cách chấm bài").click();
  await expect(grading.getByRole("listitem").first()).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(hero).toContainText("Đang làm");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Given a fix-ai exercise, When revealing hints and failing three submissions, Then hints open one by one and the API-gated solution opens", async ({ page, baseURL }) => {
  const state = await mock(page, baseURL!);
  await page.goto(`/practice/${SLUG}/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Phân trang");
  await expect(page.getByText("AI khẳng định")).toBeVisible();
  await expect(page.getByText(props(SLUG)["aiClaim.vi"])).toBeVisible();
  // Màn làm bài chia tab (đề / gợi ý và lời giải / các lần chạy): gợi ý không hiện cho tới khi mở tab đó.
  await expect(page.getByText("Đã mở 0/3")).toBeHidden();
  await page.getByRole("tab", { name: "Gợi ý & lời giải" }).click();
  await expect(page.getByText("Đã mở 0/3")).toBeVisible();
  await page.getByRole("button", { name: "Xem gợi ý đầu tiên" }).click();
  await expect(page.getByText("Đã mở 1/3")).toBeVisible();
  await page.getByRole("button", { name: "Xem gợi ý 2/3" }).click();
  await expect(page.getByText("Đã mở 2/3")).toBeVisible();
  await expect(page.getByText("0/3 lần nộp chưa đạt")).toBeVisible();
  await expect(page.getByRole("button", { name: "Xem lời giải" })).toHaveCount(0);
  await shoot(page, "practice", 1440);

  for (let attempt = 1; attempt <= 3; attempt++) {
    await page.getByRole("button", { name: "Nộp bài" }).click();
    await expect(page.getByText("Qua 2/5 test")).toBeVisible();
    await expect(page.getByRole("button", { name: "Nộp bài" })).toBeEnabled();
  }
  // Test ẩn sai thì nói test đó thử gì; bấm sang test ẩn khác thì đổi theo.
  const why = page.locator("[data-why-wrong]");
  const note = (n: number) => props(SLUG)[`hiddenNote.${n}.vi`].replaceAll("`", "");
  await expect(why).toContainText(note(1));
  await page.getByRole("button", { name: /^Test ẩn 3/ }).click();
  await expect(why).toContainText(note(3));
  if (SHOTS)
    for (const width of [390, 1243, 1440, 1920])
      for (const scheme of ["light", "dark"] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
        if (width < 600) await page.getByRole("tablist", { name: "Chuyển khung" }).getByRole("tab", { name: "Kết quả" }).click();
        await page.screenshot({ path: path.join(SHOTS, `practice-why-${width}-${scheme}.png`) });
      }
  if (SHOTS) {
    // Đi qua 390px làm khung trái về lại "Đề bài": mở lại tab gợi ý trước khi xem lời giải.
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("tab", { name: "Gợi ý & lời giải" }).click();
  }
  await expect(page.getByRole("button", { name: "Xem lời giải" })).toBeVisible();
  await page.getByRole("button", { name: "Xem lời giải" }).click();
  await expect(page.getByText("solution/Main.java")).toBeVisible();
  expect(state.solutionRequests).toBe(1);
  await shoot(page, "practice-solved", 1920, true, async () => {
    await page.getByRole("tab", { name: "Gợi ý & lời giải" }).click();
    await page.getByRole("button", { name: "Xem lời giải" }).click();
    await expect(page.getByText("solution/Main.java")).toBeVisible();
  });
  await shoot(page, "practice", 390);
});

// Lỗi làm bài test trên lúc đỏ lúc xanh: đề dựng sẵn ở server nên hàng tab có ngay, còn gợi ý chờ GET /api/code/exercises/<slug>.
// Bấm tab "Gợi ý & lời giải" trước khi API trả lời thì lúc dữ liệu về, tab bật lại "Đề bài" (màn làm bài bị dựng lại từ đầu).
test("Given the exercise is still loading, When opening the hints tab, Then the tab stays open once the exercise arrives", async ({ page, baseURL }) => {
  await mock(page, baseURL!);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === `/api/code/exercises/${SLUG}`,
    async (route) => {
      await held;
      await route.fallback();
    },
  );
  await page.goto(`/practice/${SLUG}/`);
  const tab = page.getByRole("tab", { name: "Gợi ý & lời giải" });
  // Bấm tới khi React nhận (trang có thể chưa hydrate xong ở lần bấm đầu).
  await expect(async () => {
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true", { timeout: 500 });
  }).toPass();
  await expect(page.getByText("Đã mở 0/3")).toHaveCount(0);

  release();
  await expect(page.getByText("Đã mở 0/3")).toBeVisible();
  await expect(tab).toHaveAttribute("aria-selected", "true");
});
