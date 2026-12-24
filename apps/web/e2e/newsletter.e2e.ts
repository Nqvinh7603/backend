import { expect, test, type Page } from "@playwright/test";
import { mockApi, users } from "./mock-api";

// Bản tin bài mới với API giả. Từ 07/12/2026 bản tin là một loại chiến dịch ở Email › Chiến dịch (features/admin/campaigns-panel.tsx,
// campaign-sheet.tsx): tạo chiến dịch, chọn bài thật của web, xem trước trong iframe, gửi có hộp xác nhận ghi đúng số người,
// rồi xem kết quả. Trang cũ /admin/newsletter/ (bảng bài viết, mỗi dòng một nút Gửi) chuyển về đây.
const PREVIEW_HTML = `<!doctype html><html lang="vi"><body><h1>Bài mới trên SteelReed</h1><a href="#">Đọc bài</a></body></html>`;
const AT = "2026-11-24T10:00:00Z";

type PostPayload = { slug: string; coverPath: string | null; copies: { vi: { title: string; path: string }; en?: { path: string } } };
type Campaign = { id: number; type: string; status: string; name: string | null; title: string | null; content: { copies: object; post?: PostPayload | null }; audience: object; createdByEmail: string; createdAt: string; updatedAt: string; startedAt: string | null; recipients: number; pending: number; sent: number; failed: number; postSlug: string | null };
type State = { campaigns: Campaign[]; created: { type: string; content: { post?: PostPayload | null } }[]; sentIds: number[] };

// `recipients`: số người sẽ nhận (POST /audience). Hạn mức ngày còn 5 thư, phần còn lại chờ sang ngày sau.
async function openCampaigns(page: Page, baseURL: string | undefined, recipients = 12): Promise<State> {
  await mockApi(page, baseURL!, { me: users.owner });
  const state: State = { campaigns: [], created: [], sentIds: [] };
  await page.route(
    (url) => /^\/api\/admin\/(email|newsletter)\//.test(url.pathname),
    async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^\/api\/admin/, "");
      const method = request.method();
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      const byId = path.match(/^\/email\/campaigns\/(\d+)(\/send)?$/);
      if (path === "/newsletter/summary") return json({ subscribers: recipients, dailyCap: 400, sentLast24h: 395, remainingToday: 5, announced: state.campaigns.filter((item) => item.startedAt && item.postSlug).map((item) => ({ slug: item.postSlug, campaignId: item.id, sentAt: item.startedAt })) });
      if (path === "/email/campaigns" && method === "GET") return json({ items: [...state.campaigns].reverse(), total: state.campaigns.length });
      if (path === "/email/campaigns" && method === "POST") {
        const body = JSON.parse(request.postData()!) as { type: string; name: string | null; content: Campaign["content"]; audience: object };
        state.created.push(body);
        const campaign: Campaign = { id: state.campaigns.length + 1, type: body.type, status: "DRAFT", name: body.name, title: body.content.post?.copies.vi.title ?? null, content: body.content, audience: body.audience, createdByEmail: users.owner.email, createdAt: AT, updatedAt: AT, startedAt: null, recipients: 0, pending: 0, sent: 0, failed: 0, postSlug: body.content.post?.slug ?? null };
        state.campaigns.push(campaign);
        return json(campaign, 201);
      }
      if (path === "/email/campaigns/audience") return json({ recipients, overCap: 0 });
      if (path === "/email/campaigns/preview") return json({ subject: "Bài mới: X", html: PREVIEW_HTML, text: "x" });
      const campaign = byId && state.campaigns.find((item) => item.id === Number(byId[1]));
      if (campaign && byId[2] && method === "POST") {
        state.sentIds.push(campaign.id);
        Object.assign(campaign, { status: "SENDING", startedAt: AT, updatedAt: AT, recipients, sent: 5, pending: recipients - 5 });
        return json(campaign);
      }
      if (campaign && method === "GET") return json({ campaign, results: { clicks: 0, signups: 0, unsubscribes: 0, paidOrders: 0, failures: [] } });
      return route.fallback();
    },
  );
  // Link cũ của tab Bản tin.
  await page.goto("/admin/newsletter/");
  await expect(page).toHaveURL(/\/admin\/email\/campaigns\/$/);
  return state;
}

// Mở ngăn "Chiến dịch mới", chọn loại Bản tin bài mới và một bài chưa báo; trả ngăn và tiêu đề bài đã chọn.
async function draftPostCampaign(page: Page) {
  await page.getByRole("button", { name: "Tạo chiến dịch" }).click();
  const sheet = page.getByRole("dialog", { name: "Chiến dịch mới" });
  await sheet.getByRole("radio", { name: "Bản tin bài mới" }).click();
  await sheet.getByRole("combobox", { name: "Bài viết" }).click();
  // Bài nào cũng được (bài thật của web, đổi theo ngày): lấy một bài còn chọn được, các bước sau so theo tiêu đề và slug của nó.
  const option = page.getByRole("option").and(page.locator(":not([data-disabled])")).first();
  const title = (await option.textContent())!.trim();
  await option.click();
  await expect(sheet.getByRole("combobox", { name: "Bài viết" })).toContainText(title);
  return { sheet, title };
}

test("Given newsletter.send, When sending a new-post campaign, Then confirm shows the count, the campaign is queued and the post turns sent", async ({ page, baseURL }) => {
  const state = await openCampaigns(page, baseURL);
  await expect(page.getByText("Chưa có chiến dịch nào. Bấm Tạo chiến dịch để bắt đầu.")).toBeVisible();
  const { sheet, title } = await draftPostCampaign(page);
  await expect(sheet.getByText("12 người sẽ nhận")).toBeVisible();

  await sheet.getByRole("button", { name: "Gửi ngay" }).click();
  const dialog = page.getByRole("dialog", { name: "Gửi chiến dịch này?" });
  await expect(dialog).toContainText("“Bản tin bài mới” sẽ được xếp hàng tới 12 người ngay bây giờ");
  await dialog.getByRole("button", { name: "Gửi tới 12 người" }).click();
  await expect(dialog).toHaveCount(0);

  // Lưu nháp rồi gửi: nội dung là đúng bài đã chọn, ảnh bìa JPEG cho email, đường dẫn hai thứ tiếng.
  expect(state.created).toHaveLength(1);
  expect(state.created[0].type).toBe("POST");
  const post = state.created[0].content.post!;
  expect(post.copies.vi.title).toBe(title);
  expect(post.coverPath).toMatch(/^\/email\/covers\/[a-z-]+\.jpg$/);
  expect(post.copies.vi.path).toBe(`/posts/${post.slug}/`);
  expect(post.copies.en?.path).toBe(`/en/posts/${post.slug}/`);
  expect(state.sentIds).toEqual([state.campaigns[0].id]);

  // Bảng có dòng của chiến dịch, đang gửi 5/12; ngăn chuyển sang kết quả và nói phần còn lại đi tiếp ngày sau (trần mỗi ngày).
  const row = page.getByRole("row", { name: `${title}, mở chi tiết` });
  await expect(row).toContainText("Đang gửi");
  await expect(row).toContainText("5/12");
  const results = page.getByRole("dialog", { name: "Chiến dịch #1" });
  await expect(results).toContainText("Gửi hàng loạt có trần mỗi ngày: phần còn lại tự đi tiếp vào ngày sau.");
  await expect(results.getByRole("button", { name: "Gửi ngay" })).toHaveCount(0);

  // Mỗi bài chỉ báo một lần: trong chiến dịch mới, bài vừa gửi không chọn lại được. Ngăn kết quả che nút tạo nên đóng trước.
  await results.getByRole("button", { name: "Close" }).click();
  await expect(results).toHaveCount(0);
  await page.getByRole("button", { name: "Tạo chiến dịch" }).click();
  const next = page.getByRole("dialog", { name: "Chiến dịch mới" });
  await next.getByRole("radio", { name: "Bản tin bài mới" }).click();
  await next.getByRole("combobox", { name: "Bài viết" }).click();
  await expect(page.getByRole("option", { name: `${title} (đã báo)` })).toBeDisabled();
});

test("Given a post, When previewing, Then the rendered email shows in a sandboxed iframe", async ({ page, baseURL }) => {
  await openCampaigns(page, baseURL);
  const { sheet } = await draftPostCampaign(page);
  await sheet.getByRole("button", { name: "Xem trước" }).click();
  const dialog = page.getByRole("dialog", { name: "Xem trước" });
  await expect(dialog).toContainText("Tiêu đề: Bài mới: X");
  const frame = dialog.locator("iframe");
  await expect(frame).toHaveAttribute("sandbox", "");
  await expect(page.frameLocator("iframe").getByRole("heading")).toHaveText("Bài mới trên SteelReed");
});

test("Given nobody to receive it, Then the count says so and sending is disabled", async ({ page, baseURL }) => {
  const state = await openCampaigns(page, baseURL, 0);
  const { sheet } = await draftPostCampaign(page);
  await expect(sheet.getByText("0 người sẽ nhận")).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Gửi ngay" })).toBeDisabled();
  // Vẫn lưu nháp được để gửi sau.
  await expect(sheet.getByRole("button", { name: "Lưu nháp" })).toBeEnabled();
  expect(state.sentIds).toEqual([]);
});
