import type { BrowserContext, Page, Route } from "@playwright/test";

// API giả cho khu quản trị: chặn mọi /api/** trong trình duyệt, giữ trạng thái vai trò trong bộ nhớ
// và áp lại vài luật của Spring Boot (rank, quyền, 409) để kiểm được cả đường lỗi.

// Danh mục quyền như bảng `permission` của API (enum Permission): `ownerOnly` không bao giờ cấp cho vai trò khác OWNER.
const CATALOGUE: { key: string; description: string; ownerOnly?: true }[] = [
  { key: "users.read", description: "List and view users" },
  { key: "users.manage", description: "Enable or disable users" },
  { key: "users.detail", description: "Read one member's private activity summary", ownerOnly: true },
  { key: "users.impersonate", description: "Sign in as a member (support)", ownerOnly: true },
  { key: "roles.assign", description: "Assign roles to users" },
  { key: "roles.manage", description: "Create, edit and delete custom roles" },
  { key: "invites.manage", description: "Create, list and revoke invites" },
  { key: "contributions.review", description: "Review reader contributions" },
  { key: "comments.moderate", description: "Review reported comments and ban commenters" },
  { key: "content.edit", description: "Edit content (reserved)" },
  { key: "content.manage", description: "Publish, hide or feature posts and questions" },
  { key: "newsletter.send", description: "Email subscribers about new posts" },
  { key: "members.approve", description: "Approve Pro requests, grant or revoke Pro, confirm payments" },
  { key: "orders.view", description: "See orders, Pro requests, transfers and alerts" },
  { key: "plans.manage", description: "Change plans, the launch promo, vouchers and gift codes" },
  { key: "analytics.read", description: "Read activity, sources, funnel, referrals and level-test boards" },
  { key: "features.manage", description: "Choose who sees each unreleased feature and launch it" },
  { key: "menu.manage", description: "Order, hide and badge the items of the sidebar menu" },
  { key: "settings.manage", description: "Change site settings" },
  { key: "audit.read", description: "Read the audit log" },
];
export const ALL_PERMISSIONS = CATALOGUE.map((permission) => permission.key);
// ADMIN giữ mọi quyền trừ quyền chỉ của chủ sở hữu (V57).
const ADMIN_PERMISSIONS = CATALOGUE.filter((permission) => !permission.ownerOnly).map((permission) => permission.key);

type Role = { id: number; key: string; name: string; description: string; rank: number; system: boolean; permissions: string[]; members: number };
export type Me = { id: number; email: string; name: string; role: { key: string; name: string; rank: number }; permissions: string[] };

export function seedRoles(): Role[] {
  return [
    { id: 1, key: "OWNER", name: "Owner", description: "Full control", rank: 100, system: true, permissions: ALL_PERMISSIONS, members: 1 },
    { id: 2, key: "ADMIN", name: "Admin", description: "Runs the site; cannot touch owners", rank: 80, system: true, permissions: ADMIN_PERMISSIONS, members: 2 },
    { id: 3, key: "EDITOR", name: "Editor", description: "Reviews contributions and edits content", rank: 50, system: true, permissions: ["contributions.review", "content.edit"], members: 3 },
    { id: 4, key: "COMMUNITY_REVIEWER", name: "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", description: "Duyệt câu hỏi phỏng vấn do người đọc gửi, không đụng tới nội dung bài.", rank: 30, system: false, permissions: ["contributions.review"], members: 0 },
    { id: 5, key: "MEMBER", name: "Member", description: "Signed-in reader", rank: 10, system: true, permissions: [], members: 1284 },
  ];
}

export const users = {
  owner: { id: 1, email: "owner@example.com", name: "Nguyễn Văn Chủ", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: ALL_PERMISSIONS },
  admin: { id: 2, email: "admin@example.com", name: "Trần Thị Quản Trị", role: { key: "ADMIN", name: "Admin", rank: 80 }, permissions: ADMIN_PERMISSIONS },
  moderator: { id: 8, email: "mod@example.com", name: "Võ Kiểm Duyệt", role: { key: "MODERATOR", name: "Người kiểm duyệt", rank: 40 }, permissions: ["comments.moderate"] },
  reviewer: { id: 7, email: "reviewer@example.com", name: "Lê Duyệt", role: { key: "COMMUNITY_REVIEWER", name: "Người duyệt cộng đồng", rank: 30 }, permissions: ["contributions.review"] },
  member: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [] },
} satisfies Record<string, Me>;

const problem = (route: Route, status: number, detail: string) => route.fulfill({ status, contentType: "application/problem+json", body: JSON.stringify({ type: "about:blank", title: "Error", status, detail }) });
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

export type MockOptions = { me: Me; roles?: Role[]; pendingInviteRoles?: string[]; summary?: Record<string, number> };

// Dữ liệu mẫu cho Tổng quan và các mục Pro / bình luận / cảnh báo / nội dung.
const DEFAULT_SUMMARY = { paymentsClaimed: 3, proRequestsPending: 2, commentsReported: 5, alertsOpen: 1, contributionsPending: 1, usersTotal: 1284, usersNew7d: 37, proActive: 46, revenueMonthVnd: 2_370_000 };
const SUMMARY_FIELDS: Record<string, string> = { paymentsClaimed: "members.approve", proRequestsPending: "members.approve", alertsOpen: "members.approve", proActive: "members.approve", revenueMonthVnd: "members.approve", commentsReported: "comments.moderate", contributionsPending: "contributions.review", usersTotal: "users.read", usersNew7d: "users.read" };
const proUser = (id: number, name: string, email: string) => ({ id, name, email, rank: 10 });
const PRO_USERS = [proUser(41, "Hoàng Minh Đức", "duc.hoang@example.com"), proUser(42, "Lý Thu Trang", "trang.ly@example.com"), proUser(43, "Bùi Quốc Khánh", "khanh.bui@example.com"), proUser(44, "Đặng Mai Anh", "maianh.dang@example.com")];
const ORDERS = PRO_USERS.map((user, index) => ({ id: 900 + index, code: `SR${["7KQ2M", "4XW9P", "J3D8T", "Z5N1C"][index]}`, user, plan: index % 2 ? "PRO_12M" : "PRO_3M", amountVnd: index % 2 ? 199000 : 49000, months: index % 2 ? 12 : 3, promo: index % 2 === 0, status: index < 3 ? "PAID_CLAIMED" : "PENDING", createdAt: `2026-11-2${index + 3}T02:15:00Z`, expiresAt: `2026-11-2${index + 4}T02:15:00Z`, claimedAt: index < 3 ? `2026-11-2${index + 3}T02:40:00Z` : null }));
const REQUESTS = PRO_USERS.slice(0, 2).map((user, index) => ({ id: 700 + index, user, status: "PENDING", goal: index ? "Chuẩn bị phỏng vấn vị trí backend senior ở công ty fintech." : "Sinh viên năm cuối, muốn ôn phần hệ thống phân tán.", profileUrl: index ? "https://github.com/example" : null, createdAt: `2026-11-2${index + 5}T09:00:00Z` }));
const COMMENTS = [0, 1, 2, 3, 4].map((index) => ({ id: 500 + index, target: index % 2 ? "post:spring-transaction" : "question:jvm/gc-basics", author: { id: 60 + index, name: ["Khách lạ", "Nguyễn An", "Trần Bình", "Phạm Chi", "Lê Dũng"][index], email: `u${index}@example.com`, rank: 10, banned: false }, body: ["Mua khoá học giá rẻ tại link này!!!", "Bài viết sai ở đoạn isolation level.", "Spam quảng cáo", "Câu trả lời này chép từ chỗ khác.", "Không liên quan tới bài."][index], status: "VISIBLE", reportCount: 3 - (index % 3), reasons: ["SPAM"], notes: [], createdAt: `2026-11-2${index}T08:00:00Z` }));
// Phễu 7 ngày ở Tổng quan: [sự kiện, số người].
const FUNNEL: [string, number][] = [["signup", 37], ["onboarding_step", 21], ["pro_trial_used", 9], ["checkout_opened", 6], ["order_confirmed", 2]];
const CONTENT = ["Transaction trong Spring", "Isolation level và các hiện tượng đọc", "Kafka consumer group", "Cache aside với Redis", "Garbage collector G1"].map((title, index) => ({ type: index % 2 ? "question" : "post", slug: `mau-${index}`, titleVi: title, titleEn: null, group: "spring", groupLabel: "Spring", date: `2026-11-${10 + index}`, frontmatter: { status: null, featured: index === 0, publishAt: null, access: index % 2 ? "pro" : null }, shared: null, languages: {} }));
export type MockState = { roles: Role[]; requests: { method: string; path: string; body?: unknown }[] };

export async function mockApi(context: BrowserContext | Page, baseURL: string, options: MockOptions): Promise<MockState> {
  const state: MockState = { roles: options.roles ?? seedRoles(), requests: [] };
  const me = options.me;
  const has = (permission: string) => me.permissions.includes(permission);
  let nextId = 100;
  const browserContext = "context" in context ? context.context() : context;
  await browserContext.addCookies([{ name: "SESSION", value: "e2e", url: baseURL }]);

  await context.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, "");
    const method = request.method();
    const body = request.postData() ? JSON.parse(request.postData()!) : undefined;
    state.requests.push({ method, path, body });

    if (path === "/me") return json(route, me);
    if (path === "/admin/summary") {
      const summary: Record<string, number> = { ...DEFAULT_SUMMARY, ...options.summary };
      return json(route, Object.fromEntries(Object.entries(summary).map(([key, value]) => [key, has(SUMMARY_FIELDS[key]) ? value : null])));
    }
    // Lộ trình ôn: thành viên chưa lập thì API trả 404 (features/plan/api.ts), không phải một object rỗng.
    if (path === "/me/plan") return problem(route, 404, "No plan");
    // Tổng quan: phễu 7 ngày, hoạt động hôm nay, chi phí AI, đấu nhanh.
    if (path === "/admin/funnel") return json(route, { steps: FUNNEL.map(([event, last7]) => ({ event, detail: null, last7, last30: last7 * 4 })), details: [], daily: [] });
    if (path === "/admin/activity") return json(route, { day: url.searchParams.get("day"), from: url.searchParams.get("day"), to: url.searchParams.get("day"), kpis: { activeMembers: 18, signups: 4, questions: 96, posts: 12, codeRuns: 7, codeSubmits: 3, mocks: 1, challenges: 0, ordersPaid: 2 }, items: [], total: 0, page: 0, size: 5 });
    if (path === "/admin/ai-interview/spend") return json(route, { month: "2026-12", costUsd: 0, capUsd: 20, todayUsd: 0, dailyCapUsd: 2, calls: 0, averageUsd: 0, refusals: 0, paused: false, configured: true, model: "claude-opus-5-5", topUsers: [] });
    if (path === "/admin/duels/stats") return json(route, { today: 0, completedToday: 0, forfeitToday: 0, week: 0 });
    // Bảng Đơn hàng: đơn và yêu cầu Pro chung một bảng, dòng cần xử lý (báo đã chuyển, chờ duyệt) ghim đầu.
    if (path === "/admin/pro/inbox") {
      const kind = url.searchParams.get("kind") ?? "ALL";
      const status = url.searchParams.get("status") ?? "ALL";
      const size = Number(url.searchParams.get("size") ?? 50);
      const rows = [
        ...ORDERS.map((order) => ({ state: order.status, item: { kind: "ORDER", pinned: order.status === "PAID_CLAIMED", order } })),
        ...REQUESTS.map((request) => ({ state: request.status, item: { kind: "REQUEST", pinned: request.status === "PENDING", request } })),
      ].filter(({ state, item }) => (kind === "ALL" || item.kind === kind) && (status === "ALL" || (status === "ACTION" ? item.pinned : state === status)));
      rows.sort((a, b) => Number(b.item.pinned) - Number(a.item.pinned));
      return json(route, { items: rows.slice(0, size).map((row) => row.item), page: 0, size, total: rows.length, pinned: rows.filter((row) => row.item.pinned).length });
    }
    if (path === "/admin/pro/transfers") return json(route, { items: [], page: 0, size: 100, total: 0 });
    if (path === "/admin/pro/vouchers" || path === "/admin/pro/gifts") return json(route, { items: [], page: 0, size: 50, total: 0 });
    if (path === "/admin/pro/orders") return json(route, { items: ORDERS.filter((order) => (url.searchParams.get("status") ?? "ALL") === "ALL" || order.status === url.searchParams.get("status")), nextCursor: null });
    if (path === "/admin/pro/requests") return json(route, { items: url.searchParams.get("status") === "PENDING" ? REQUESTS : [], nextCursor: null });
    if (path === "/admin/pro/members") return json(route, { items: [], nextCursor: null });
    if (path === "/admin/pro/alerts") return json(route, { items: [{ id: 1, user: PRO_USERS[2], kind: "MULTI_COUNTRY", day: "2026-11-26", detail: { countries: ["VN", "SG", "US"] }, createdAt: "2026-11-26T10:00:00Z", acknowledgedAt: null }], nextCursor: null });
    if (path === "/admin/pro/plans") return json(route, [{ code: "PRO_3M", nameVi: "Pro 3 tháng", nameEn: "Pro 3 months", priceVnd: 79000, months: 3, active: true }, { code: "PRO_12M", nameVi: "Pro 12 tháng", nameEn: "Pro 12 months", priceVnd: 199000, months: 12, active: true }]);
    if (path === "/admin/pro/promo") return json(route, { planCode: "PRO_3M", priceVnd: 49000, cap: 100, endsAt: null, active: true, confirmedCount: 12, remaining: 88 });
    if (path === "/admin/comments") return json(route, { items: COMMENTS, nextCursor: null });
    if (path === "/admin/comment-bans") return json(route, { items: [], nextCursor: null });
    if (path === "/admin/content") return json(route, { items: CONTENT, next: null, total: CONTENT.length });
    if (path === "/admin/content/groups") return json(route, [{ type: "post", key: "spring", label: "Spring", count: 3 }, { type: "question", key: "spring", label: "Spring", count: 2 }]);
    if (path === "/admin/permissions") return json(route, CATALOGUE);
    if (path === "/admin/roles" && method === "GET") return json(route, state.roles);
    if (path === "/admin/roles" && method === "POST") {
      if (!has("roles.manage")) return problem(route, 403, "Missing permission roles.manage");
      if (body.rank >= me.role.rank) return problem(route, 403, `You cannot create a role with rank ${body.rank}: its rank must be below yours (${me.role.rank})`);
      if (state.roles.some((role) => role.key === body.key)) return problem(route, 409, `A role with key ${body.key} already exists`);
      const created: Role = { id: nextId++, system: false, members: 0, ...body };
      state.roles.push(created);
      return json(route, created, 201);
    }
    const roleMatch = path.match(/^\/admin\/roles\/(\d+)$/);
    if (roleMatch) {
      const role = state.roles.find((item) => item.id === Number(roleMatch[1]));
      if (!role) return problem(route, 404, `No role ${roleMatch[1]}`);
      if (method === "PATCH") {
        Object.assign(role, Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)));
        return json(route, role);
      }
      if (method === "DELETE") {
        if (role.members > 0) return problem(route, 409, `Role ${role.key} still has ${role.members} member(s)`);
        if (options.pendingInviteRoles?.includes(role.key)) return problem(route, 409, `Role ${role.key} has pending invites; revoke them first`);
        state.roles = state.roles.filter((item) => item !== role);
        return route.fulfill({ status: 204 });
      }
    }
    // Bảng Người dùng (GET /api/admin/people): chủ, quản trị, một biên tập viên (hạng 50) và một thành viên.
    if (path === "/admin/people") {
      const byKey = (key: string) => state.roles.find((role) => role.key === key)!;
      const people = [
        { ...users.owner, role: "OWNER" },
        { ...users.admin, role: "ADMIN" },
        { id: 3, email: "nguyen.thi.phuong.thao.bien.tap@example.com", name: "Nguyễn Thị Phương Thảo", role: "EDITOR" },
        { id: 4, email: "doc.gia@example.com", name: "Đỗ Gia", role: "MEMBER" },
      ].map((person) => {
        const role = byKey(person.role);
        return { id: person.id, email: person.email, name: person.name, avatarUrl: null, role: role.key, roleId: role.id, roleName: role.name, roleRank: role.rank, status: "ACTIVE", createdAt: "2026-10-01T08:00:00Z", lastLoginAt: "2026-11-23T09:30:00Z", lastActiveDay: "2026-11-23", newsletter: false, signupSource: "direct", pro: null, learned: 0 };
      });
      return json(route, { items: people, next: null, total: people.length, counts: { all: people.length, pro: 0, newsletter: 0, admins: 2 } });
    }
    if (path.startsWith("/admin/users/")) return json(route, {});
    if (path === "/admin/invites" && method === "GET") return json(route, { items: [{ id: "i1", email: "moi@example.com", role: "COMMUNITY_REVIEWER", roleName: "Người duyệt cộng đồng", expiresAt: "2026-12-01T00:00:00Z" }], page: 0, size: 50, total: 1 });
    if (path === "/admin/invites" && method === "POST") return json(route, { id: "i2", email: body.email, role: "MEMBER", roleName: "Member", expiresAt: "2026-12-01T00:00:00Z", link: "http://localhost/invite/abc" }, 201);
    if (path === "/admin/contributions") return json(route, { items: [{ id: "c1", type: "QUESTION", locale: "vi", title: "Vì sao HashMap không thread-safe?", body: "", status: "PENDING", createdAt: "2026-11-20T00:00:00Z", authorName: "Hà" }], page: 0, size: 20, total: 1 });
    if (path === "/admin/settings") return json(route, { signupMode: "OPEN" });
    if (path.startsWith("/admin/audit"))
      return json(route, {
        items: [
          { id: "a5", actorEmail: "owner@example.com", action: "pro.order.confirm", target: "order:SR9HB2K", at: "2026-11-27T08:12:00Z" },
          { id: "a4", actorEmail: "admin@example.com", action: "comment.delete", target: "comment:481", at: "2026-11-27T07:40:00Z" },
          { id: "a3", actorEmail: "owner@example.com", action: "role.update", target: "role:EDITOR", at: "2026-11-26T16:05:00Z" },
          { id: "a2", actorEmail: "admin@example.com", action: "pro.request.approve", target: "user:38", at: "2026-11-26T10:30:00Z" },
          { id: "a1", action: "content.publish", target: "post:kafka-consumer-group", at: "2026-11-26T01:00:00Z" },
        ],
        page: 0,
        size: 50,
        total: 5,
      });
    // GET quản trị chưa có ở đây: 404 để màn hiện khung báo lỗi tải, không nhận một object rỗng rồi vỡ lúc đọc danh sách.
    if (path.startsWith("/admin/") && method === "GET") return problem(route, 404, `Not mocked: ${path}`);
    return json(route, {});
  });
  return state;
}
