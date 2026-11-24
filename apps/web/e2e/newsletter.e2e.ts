import { expect, test, type Page } from "@playwright/test";
import { ALL_PERMISSIONS, mockApi, users, type Me } from "./mock-api";

// Tab Bản tin với API giả: danh sách bài thật của web, xem trước trong iframe, gửi có xác nhận, lịch sử.
const sender: Me = { ...users.owner, permissions: [...ALL_PERMISSIONS, "newsletter.send"] };
const PREVIEW_HTML = `<!doctype html><html lang="vi"><body><h1>Bài mới trên Sổ ôn Backend</h1><a href="#">Đọc bài</a></body></html>`;

type Sent = { slug: string; coverPath: string | null; copies: { vi: { title: string; path: string }; en?: { path: string } } };

async function openNewsletter(page: Page, baseURL: string | undefined, subscribers = 12) {
  await mockApi(page, baseURL!, { me: sender });
  const sent: Sent[] = [];
  await page.route("**/api/admin/newsletter/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/summary")) return json({ subscribers, dailyCap: 400, sentLast24h: 395, remainingToday: 5, announced: sent.map((item, index) => ({ slug: item.slug, campaignId: index + 1, sentAt: "2026-11-24T10:00:00Z" })) });
    if (path.endsWith("/campaigns")) return json(sent.map((item, index) => ({ id: index + 1, slug: item.slug, title: item.copies.vi.title, postUrl: `http://localhost${item.copies.vi.path}`, sentByEmail: sender.email, createdAt: "2026-11-24T10:00:00Z", recipients: subscribers, queued: 7, sent: 5, failed: 0 })));
    if (path.endsWith("/preview")) return json({ subject: "Bài mới: X", html: PREVIEW_HTML, text: "x" });
    if (path.endsWith("/send")) {
      const body = JSON.parse(request.postData()!) as Sent;
      sent.push(body);
      return json({ id: sent.length, slug: body.slug, title: body.copies.vi.title, postUrl: "", createdAt: "2026-11-24T10:00:00Z", recipients: subscribers, queued: subscribers, sent: 0, failed: 0 }, 201);
    }
    return json({});
  });
  await page.goto("/admin/");
  await page.getByRole("tab", { name: "Bản tin" }).click();
  return sent;
}

test("Given newsletter.send, When sending the newest post, Then confirm shows the count and the post turns sent", async ({ page, baseURL }) => {
  const sent = await openNewsletter(page, baseURL);
  await expect(page.getByText("Còn 5 / 400 thư")).toBeVisible();
  const firstRow = page.getByRole("table").first().getByRole("row").nth(1);
  const title = (await firstRow.locator("td").first().locator("p").first().textContent())!;
  await expect(firstRow).toContainText("Chưa gửi");

  await firstRow.getByRole("button", { name: "Gửi" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`“${title}” sẽ được gửi tới 12 người đăng ký`);
  await expect(dialog).toContainText("7 thư vượt hạn mức hôm nay");
  await dialog.getByRole("button", { name: "Gửi cho 12 người đăng ký" }).click();

  await expect(page.getByRole("status")).toContainText("Đã xếp hàng 12 thư");
  expect(sent).toHaveLength(1);
  expect(sent[0].coverPath).toMatch(/^\/email\/covers\/[a-z-]+\.jpg$/);
  expect(sent[0].copies.vi.path).toBe(`/posts/${sent[0].slug}/`);
  expect(sent[0].copies.en?.path).toBe(`/en/posts/${sent[0].slug}/`);
  await expect(firstRow).toContainText("Đã gửi");
  await expect(firstRow.getByRole("button", { name: "Gửi" })).toHaveCount(0);
  await expect(page.getByRole("table").nth(1)).toContainText(title);
});

test("Given a post, When previewing, Then the rendered email shows in a sandboxed iframe", async ({ page, baseURL }) => {
  await openNewsletter(page, baseURL);
  await page.getByRole("table").first().getByRole("row").nth(1).getByRole("button", { name: "Xem trước" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Tiêu đề thư: Bài mới: X");
  const frame = dialog.locator("iframe");
  await expect(frame).toHaveAttribute("sandbox", "");
  await expect(page.frameLocator("iframe").getByRole("heading")).toHaveText("Bài mới trên Sổ ôn Backend");
});

test("Given no subscribers, Then sending is disabled with a reason", async ({ page, baseURL }) => {
  await openNewsletter(page, baseURL, 0);
  await expect(page.getByText("Chưa có ai đăng ký nên chưa gửi được.")).toBeVisible();
  await expect(page.getByRole("table").first().getByRole("row").nth(1).getByRole("button", { name: "Gửi" })).toBeDisabled();
});
