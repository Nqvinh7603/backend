import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

// Review PR: báo nhầm thì phải nói vì sao đoạn đó không sai (thành viên góp ý trên Threads, 24/12/2026). Ba trường hợp: đoạn
// hay bị nghi (bài có ghi lý do), đoạn nằm sát lỗi thật, và đoạn không có gì. Đề và lý do lấy từ bài thật của API.
const SLUG = "wallet-transfer";
const FILE = "src/main/java/com/example/wallet/WalletService.java";
const SHOTS = process.env.SHOTS;
const DIR = path.resolve(__dirname, "../../api/src/main/resources/review-pr", SLUG);
const MARKER = /\s*(?:\/\/|#)#(\+?[a-z0-9-]+(?:,\+?[a-z0-9-]+)*)\s*$/;

const source = fs.readFileSync(path.join(DIR, "after", FILE), "utf8").trimEnd().split("\n");
const code = source.map((line) => line.replace(MARKER, ""));
const linesOf = (id: string) => source.flatMap((line, index) => (MARKER.exec(line)?.[1].split(",").includes(id) ? [index + 1] : []));
const data = JSON.parse(fs.readFileSync(path.join(DIR, "exercise.json"), "utf8")) as { title: { vi: string; en: string }; cleared: { id: string; why: { vi: string; en: string } }[] };

const cleared = data.cleared.find((item) => linesOf(item.id).length > 0)!;
const fineLine = linesOf(cleared.id)[0];
const issue = linesOf("ownership");
const nearLine = Math.max(...issue) + 1;
// Dòng ở xa mà API vẫn tính là chỉ ra lỗi (chỗ gọi, câu query phía sau): nhận xét dẫn tới lời giải của lỗi đó.
const callerLine = 10;
const both = (text: string) => ({ vi: text, en: text });

const exercise = {
  slug: SLUG,
  level: "JUNIOR",
  topic: "transactions",
  minutes: 8,
  title: data.title,
  pr: { number: 87, branch: "agent/wallet-transfer", base: "main", author: "ai-agent[bot]", commit: "feat(wallet): add transfer", body: both("Chuyển tiền giữa hai ví.") },
  files: [{ path: FILE, language: "java", added: true, additions: code.length, deletions: 0, lineCount: code.length, lines: code.map((text, index) => ({ kind: "ADD", newLine: index + 1, text })) }],
  attempts: 0,
  best: 0,
};
const graded = {
  score: 0,
  found: 0,
  partial: 0,
  missed: 1,
  falsePositives: 3,
  attempts: 1,
  best: 0,
  decision: "REQUEST_CHANGES",
  expectedDecision: "REQUEST_CHANGES",
  decisionPenalty: 0,
  seniorReview: both("Review mẫu."),
  issues: [
    {
      id: "ownership",
      category: "SECURITY",
      categories: ["SECURITY"],
      severity: "HIGH",
      status: "MISSED",
      locations: [{ file: FILE, from: Math.min(...issue), to: Math.max(...issue) }],
      title: both("Không kiểm chủ ví"),
      explanation: both("Ai cũng chuyển được tiền từ ví của người khác."),
      fixFile: FILE,
      fix: "// kiểm chủ ví",
      related: [],
    },
  ],
};

async function mock(page: Page, baseURL: string) {
  await page.context().addCookies([{ name: "SESSION", value: "valid-owner-e2e", url: baseURL }]);
  const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/api/**", async (route) => {
    const p = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (p === "/me") return json(route, { id: 1, email: "owner@example.com", name: "Chủ site", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: [], tier: "PRO", features: { reviewPr: true } });
    if (p === `/review-pr/${SLUG}`) return json(route, exercise);
    if (p === `/review-pr/${SLUG}/submissions`) {
      // Như API: chỉ báo nhầm vào đoạn bài đã ghi lý do mới có `why`.
      const { marks } = route.request().postDataJSON() as { marks: { from: number }[] };
      return json(route, { ...graded, marks: marks.map((mark, index) => (mark.from === callerLine ? { index, verdict: "HIT", issueId: "ownership" } : { index, verdict: "FALSE_POSITIVE", why: mark.from === fineLine ? cleared.why : null })) });
    }
    return json(route, {});
  });
}

async function comment(page: Page, line: number, category: string) {
  await page.getByRole("button", { name: new RegExp(`^Dòng ${line}:`) }).click();
  const form = page.getByRole("form", { name: /^Nhận xét / });
  await form.getByText(category, { exact: true }).click();
  await form.getByRole("button", { name: "Thêm nhận xét" }).click();
  await expect(form).toHaveCount(0);
}

test("Given three false alarms, When the review is graded, Then each one says why that code is not wrong", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mock(page, baseURL!);
  await page.goto(`/review-pr/${SLUG}/`);
  await comment(page, fineLine, "Bảo mật");
  await comment(page, nearLine, "Bug");
  await comment(page, 1, "Thiết kế");
  await comment(page, callerLine, "Bảo mật");
  await expect(page.locator("[data-false-alarm]")).toHaveCount(0);

  await page.getByRole("button", { name: "Hoàn tất review" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Request changes", { exact: true }).click();
  await dialog.getByRole("button", { name: "Nộp review" }).click();

  const fine = page.locator('[data-false-alarm="fine"]');
  await expect(fine).toHaveText(cleared.why.vi.replaceAll("`", ""));
  await expect(page.locator('[data-false-alarm="near"]')).toContainText(`dòng ${Math.min(...issue)}–${Math.max(...issue)}`);
  await expect(page.locator('[data-false-alarm="plain"]')).toContainText("Không thấy vấn đề ở đoạn này");
  await page.locator("table").getByRole("button", { name: "Không kiểm chủ ví", exact: true }).click();
  await expect(page.locator("#inline-issue-ownership")).toBeInViewport();

  for (const width of [390, 1243, 1440, 1920])
    for (const scheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((isDark) => document.documentElement.classList.toggle("dark", isDark), scheme === "dark");
      await fine.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `cuộn ngang ở ${width}`).toBeLessThanOrEqual(0);
      const box = (await fine.boundingBox())!;
      expect(box.x + box.width, `chữ nằm trong màn ở ${width}`).toBeLessThanOrEqual(width);
      if (SHOTS) {
        await page.waitForTimeout(350);
        await page.screenshot({ path: path.join(SHOTS, `review-why-${width}-${scheme}.png`) });
      }
    }
});
