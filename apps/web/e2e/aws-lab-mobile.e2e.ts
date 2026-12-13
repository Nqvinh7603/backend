import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type Route } from "@playwright/test";

// Trang một AWS lab ở 375px, sáng và tối, với API giả: không cuộn ngang cả trang, editor và ô output tự cuộn bên trong,
// chữ đủ tương phản (WCAG AA 4.5:1 cho chữ thường). Đề, gợi ý, điểm chấm và script mẫu đọc thẳng từ thư mục lab của API;
// lượt chạy cuối là kết quả "chưa đạt" với output dài (ARN, dòng log dài) như máy chấm thật trả về.
// SHOTS=<thư mục> thì chụp thêm ảnh từng chế độ.
const LABS = path.join(__dirname, "../../api/src/main/resources/aws-labs");
const SHOTS = process.env.SHOTS;

function detail(slug: string) {
  const dir = path.join(LABS, slug);
  const lab = JSON.parse(fs.readFileSync(path.join(dir, "lab.json"), "utf8"));
  const starter = fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((name) => name.startsWith("starter."))!), "utf8");
  const longLine = `arn:aws:iam::000000000000:role/service-role/${"very-long-role-name-".repeat(6)}end`;
  const output = Array.from({ length: 120 }, (_, i) => (i % 10 === 0 ? `aws_security_group.web: Creation complete after 1s [id=sg-0123456789abcdef0] ${longLine}` : `line ${i}: {"Buckets":[{"Name":"lab-bucket-${i}","CreationDate":"2026-12-13T08:00:00.000Z"}],"Owner":{"ID":"${"a".repeat(64)}"}}`)).join("\n");
  const checks = (lab.checks as { id: string }[]).map((check, index) => ({ id: check.id, passed: index === 0, found: index === 0 ? null : `${longLine} (found something else)` }));
  return {
    slug, order: lab.order, mode: lab.mode, access: "FREE", level: lab.level, minutes: lab.minutes, title: lab.title, summary: lab.summary, task: lab.task, hints: lab.hints,
    takeaway: lab.takeaway, starter: `${starter}\n# ${longLine} ${longLine}\n`, checks: lab.checks, locked: false, passed: false, lastScript: null,
    lastRun: { id: "r1", lab: slug, phase: "DONE", position: 0, etaSeconds: 0, solutionUnlocked: false, result: { passed: false, checks, scriptExit: 1, timedOut: false, outputExceeded: true, output, bootMs: 4200, scriptMs: 2300 } },
  };
}

async function open(page: Page, baseURL: string, slug: string, theme: "light" | "dark") {
  await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);
  await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
  await page.route("**/api/**", async (route: Route) => {
    const p = new URL(route.request().url()).pathname;
    if (p === `/api/aws-labs/${slug}`) return route.fulfill({ json: detail(slug) });
    if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "PRO", features: { awsLabs: true } } });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/aws-labs/${slug}/`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // Mở output (thẻ <details>) và một gợi ý để mọi khối đều có mặt.
  await page.locator("details summary").first().click();
  const hint = page.getByRole("button", { name: /gợi ý/i }).first();
  if (await hint.isVisible()) await hint.click();
}

// Tỉ lệ tương phản của chữ với nền thật (đi ngược lên tới phần tử có nền đặc). Màu oklch đổi qua canvas thành sRGB.
async function lowContrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d")!;
    const rgba = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = "#000";
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const background = (el: Element | null): number[] => {
      for (let node = el; node; node = node.parentElement) {
        const c = rgba(getComputedStyle(node).backgroundColor);
        if (c[3] > 250) return c;
      }
      return rgba(getComputedStyle(document.body).backgroundColor);
    };
    const bad: string[] = [];
    const main = document.querySelector("main") ?? document.body;
    for (const el of main.querySelectorAll("*")) {
      const own = [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim());
      if (!own || !(el as HTMLElement).offsetParent || el.closest("[aria-hidden=true]")) continue;
      const fg = rgba(getComputedStyle(el).color);
      const bg = background(el);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 4.5) bad.push(`${ratio.toFixed(2)} ${el.tagName}.${el.className.toString().slice(0, 50)} "${el.textContent!.trim().slice(0, 30)}"`);
    }
    return bad;
  });
}

for (const theme of ["light", "dark"] as const) {
  test(`AWS lab list tab 375px ${theme}: no page scroll, readable`, async ({ page, baseURL }) => {
    const slugs = fs.readdirSync(LABS).filter((name) => fs.existsSync(path.join(LABS, name, "lab.json")));
    const items = slugs.map((slug, index) => {
      const lab = detail(slug);
      return { slug, order: lab.order, mode: lab.mode, access: lab.access, level: lab.level, minutes: lab.minutes, title: lab.title, summary: lab.summary, locked: index % 3 === 1, passed: index % 3 === 0, runs: index };
    });
    await page.context().addCookies([{ name: "SESSION", value: "e2e", url: baseURL! }]);
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.route("**/api/**", async (route: Route) => {
      const p = new URL(route.request().url()).pathname;
      if (p === "/api/aws-labs") return route.fulfill({ json: { items } });
      if (p === "/api/me") return route.fulfill({ json: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [], tier: "PRO", features: { awsLabs: true } } });
      return route.fulfill({ json: {} });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/project/?tab=aws-labs");
    await expect(page.getByRole("list", { name: "Danh sách AWS lab" }).locator("li a").first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `aws-lab-list-375-${theme}.png`), fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(await lowContrast(page)).toEqual([]);
  });
}

for (const slug of ["s3-versioning", "tf-vpc-sg"]) {
  for (const theme of ["light", "dark"] as const) {
    test(`AWS lab ${slug} 375px ${theme}: no page scroll, panels scroll inside, readable`, async ({ page, baseURL }) => {
      await open(page, baseURL!, slug, theme);
      const layout = await page.evaluate(() => {
        const scroller = document.querySelector(".cm-scroller") as HTMLElement;
        const output = [...document.querySelectorAll("details pre")][0] as HTMLElement;
        return {
          page: document.documentElement.scrollWidth - window.innerWidth,
          editorScrollsX: scroller.scrollWidth > scroller.clientWidth && getComputedStyle(scroller).overflowX !== "visible",
          editorRight: scroller.getBoundingClientRect().right,
          outputScrollsY: output.scrollHeight > output.clientHeight && getComputedStyle(output).overflowY === "auto",
          outputRight: output.getBoundingClientRect().right,
        };
      });
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `aws-lab-${slug}-375-${theme}.png`), fullPage: true });
      expect(layout.page, "page scrolls sideways").toBeLessThanOrEqual(0);
      expect(layout.editorScrollsX, "long script lines scroll inside the editor").toBe(true);
      expect(layout.editorRight).toBeLessThanOrEqual(375);
      expect(layout.outputScrollsY, "long output scrolls inside its panel").toBe(true);
      expect(layout.outputRight).toBeLessThanOrEqual(375);
      expect(await lowContrast(page)).toEqual([]);
    });
  }
}
