import { expect, test, type Page, type Route } from "@playwright/test";
import { mockApi, users, type Me } from "./mock-api";

// Đăng nhập hộ (features/access/impersonation.ts): hộp xác nhận ở ngăn chi tiết, dải báo trên mọi trang, thông báo khi bị chặn.
// SHOTS_DIR=<thư mục> thì lưu ảnh màn hình (1440 và 390) để duyệt giao diện.
const SHOTS_DIR = process.env.SHOTS_DIR;
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

const MEMBER = { id: 9, email: "lan.pham@example.com", name: "Phạm Thị Lan" };
const PERSON = { ...MEMBER, avatarUrl: null, role: "MEMBER", roleId: 5, roleName: "Member", roleRank: 10, status: "ACTIVE", createdAt: "2026-10-02T03:00:00Z", lastLoginAt: "2026-12-04T13:20:00Z", lastActiveDay: "2026-12-04", newsletter: true, signupSource: "threads", pro: null };
const DETAIL = {
  account: { ...PERSON, lastSeenAt: "2026-12-04T13:40:00Z", auth: { google: true, password: false, passwordVerified: false }, signup: { source: "threads", recordedAt: "2026-10-02T03:00:00Z" }, lastImpersonatedAt: "2026-11-28T08:15:00Z" },
  onboarding: null,
  interview: { learnedCards: 42, dueCards: 6, recentViews: [] },
  code: { exercises: 3, solved: 2, recent: [] },
  trial: [],
  saved: { count: 4, recent: [] },
  boards: { boards: 1, cards: 7 },
  funnel: [],
  payments: { orders: [], requests: [], referral: { invitedBy: null, referralStatus: null, invites: 0, rewarded: 0 } },
  activity: Array.from({ length: 14 }, (_, index) => ({ day: `2026-11-${String(21 + index).padStart(2, "0")}`, count: index % 3 })),
};

async function shot(page: Page, name: string) {
  if (!SHOTS_DIR) return;
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width > 500 ? 900 : 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS_DIR}/${name}-${width}.png` });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test("Given the owner on a member's detail, When they choose sign in as, Then a confirm dialog explains the logging and starts it", async ({ page, baseURL }) => {
  await mockApi(page, baseURL!, { me: users.owner as Me });
  let started = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (path === "/admin/people") return json(route, { items: [PERSON], next: null, total: 1, counts: { all: 1, pro: 0, newsletter: 1, admins: 0 } });
    if (path === `/admin/people/${MEMBER.id}/detail`) return json(route, DETAIL);
    if (path === `/admin/people/${MEMBER.id}/impersonate`) {
      started = true;
      return json(route, { by: 1, targetId: MEMBER.id, startedAt: "2026-12-05T10:00:00Z", expiresAt: "2026-12-05T10:30:00Z" });
    }
    return route.fallback();
  });
  await page.goto(`/admin/people/?user=${MEMBER.id}`);
  await expect(page.getByText("Lần đăng nhập hộ gần nhất")).toBeVisible();
  await page.getByRole("button", { name: "Đăng nhập với tư cách người này" }).click();
  const dialog = page.getByRole("dialog", { name: `Đăng nhập với tư cách ${MEMBER.name}?` });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Mọi thao tác sẽ ghi dưới tên người này và được lưu nhật ký.")).toBeVisible();
  await shot(page, "confirm-dialog");
  await dialog.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect.poll(() => started).toBe(true);
  await page.waitForURL((url) => url.pathname === "/");
});

test("Given an impersonated session, Then every page shows the banner with time left and blocked actions explain why", async ({ page, baseURL }) => {
  const expiresAt = new Date(Date.now() + 24 * 60_000 + 30_000).toISOString();
  const me = { ...users.member, ...MEMBER, impersonation: { by: 1, targetId: MEMBER.id, startedAt: new Date(Date.now() - 6 * 60_000).toISOString(), expiresAt } };
  await mockApi(page, baseURL!, { me: me as Me });
  let stopped = false;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === "/me/ide-tokens" && request.method() === "POST") {
      return route.fulfill({ status: 403, contentType: "application/problem+json", body: JSON.stringify({ status: 403, error: "impersonation_blocked", detail: "Not allowed while signed in as another user" }) });
    }
    if (path === "/me/ide-tokens") return json(route, []);
    if (path === "/impersonation/stop") {
      stopped = true;
      return route.fulfill({ status: 204 });
    }
    return route.fallback();
  });

  await page.goto("/");
  const banner = page.getByRole("status").filter({ hasText: "Đang dùng tài khoản" });
  await expect(banner).toContainText(`Đang dùng tài khoản ${MEMBER.name} (${MEMBER.email})`);
  await expect(banner).toContainText("còn 25 phút");
  await expect(banner.getByRole("button", { name: "Thoát" })).toBeVisible();
  await expect(banner.getByRole("button", { name: /đóng|close/i })).toHaveCount(0);
  await shot(page, "banner-home");

  await page.goto("/me/ide/");
  await expect(banner).toBeVisible();
  await page.getByLabel("Tên").fill("MacBook");
  await page.getByRole("button", { name: /Tạo/ }).click();
  await expect(page.getByText("Không làm được khi đang đăng nhập hộ người khác.").first()).toBeVisible();
  await shot(page, "blocked-action");

  await banner.getByRole("button", { name: "Thoát" }).click();
  await expect.poll(() => stopped).toBe(true);
});
