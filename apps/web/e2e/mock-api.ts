import type { BrowserContext, Page, Route } from "@playwright/test";

// API giả cho khu quản trị: chặn mọi /api/** trong trình duyệt, giữ trạng thái vai trò trong bộ nhớ
// và áp lại vài luật của Spring Boot (rank, quyền, 409) để kiểm được cả đường lỗi.

export const ALL_PERMISSIONS = ["users.read", "users.manage", "roles.assign", "roles.manage", "invites.manage", "contributions.review", "settings.manage", "audit.read", "content.edit", "analytics.read"];
const DESCRIPTIONS: Record<string, string> = {
  "users.read": "List and view users",
  "users.manage": "Enable or disable users",
  "roles.assign": "Assign roles to users",
  "roles.manage": "Create, edit and delete custom roles",
  "invites.manage": "Create, list and revoke invites",
  "contributions.review": "Review reader contributions",
  "settings.manage": "Change site settings",
  "audit.read": "Read the audit log",
  "content.edit": "Edit content (reserved)",
  "analytics.read": "Read analytics (reserved)",
};

type Role = { id: number; key: string; name: string; description: string; rank: number; system: boolean; permissions: string[]; members: number };
export type Me = { id: number; email: string; name: string; role: { key: string; name: string; rank: number }; permissions: string[] };

export function seedRoles(): Role[] {
  return [
    { id: 1, key: "OWNER", name: "Owner", description: "Full control", rank: 100, system: true, permissions: ALL_PERMISSIONS, members: 1 },
    { id: 2, key: "ADMIN", name: "Admin", description: "Runs the site; cannot touch owners", rank: 80, system: true, permissions: ALL_PERMISSIONS, members: 2 },
    { id: 3, key: "EDITOR", name: "Editor", description: "Reviews contributions and edits content", rank: 50, system: true, permissions: ["contributions.review", "content.edit"], members: 3 },
    { id: 4, key: "COMMUNITY_REVIEWER", name: "Người duyệt cộng đồng (tình nguyện viên khu vực miền Trung)", description: "Duyệt câu hỏi phỏng vấn do người đọc gửi, không đụng tới nội dung bài.", rank: 30, system: false, permissions: ["contributions.review"], members: 0 },
    { id: 5, key: "MEMBER", name: "Member", description: "Signed-in reader", rank: 10, system: true, permissions: [], members: 1284 },
  ];
}

export const users = {
  owner: { id: 1, email: "owner@example.com", name: "Nguyễn Văn Chủ", role: { key: "OWNER", name: "Owner", rank: 100 }, permissions: ALL_PERMISSIONS },
  admin: { id: 2, email: "admin@example.com", name: "Trần Thị Quản Trị", role: { key: "ADMIN", name: "Admin", rank: 80 }, permissions: ALL_PERMISSIONS },
  reviewer: { id: 7, email: "reviewer@example.com", name: "Lê Duyệt", role: { key: "COMMUNITY_REVIEWER", name: "Người duyệt cộng đồng", rank: 30 }, permissions: ["contributions.review"] },
  member: { id: 9, email: "member@example.com", name: "Phạm Đọc", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [] },
} satisfies Record<string, Me>;

const problem = (route: Route, status: number, detail: string) => route.fulfill({ status, contentType: "application/problem+json", body: JSON.stringify({ type: "about:blank", title: "Error", status, detail }) });
const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

export type MockOptions = { me: Me; roles?: Role[]; pendingInviteRoles?: string[] };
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
    if (path === "/admin/permissions") return json(route, ALL_PERMISSIONS.map((key) => ({ key, description: DESCRIPTIONS[key] })));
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
    if (path === "/admin/users") {
      const byKey = (key: string) => state.roles.find((role) => role.key === key)!;
      const people = [
        { ...users.owner, role: "OWNER" },
        { ...users.admin, role: "ADMIN" },
        { id: 3, email: "nguyen.thi.phuong.thao.bien.tap@example.com", name: "Nguyễn Thị Phương Thảo", role: "EDITOR" },
        { id: 4, email: "doc.gia@example.com", name: "Đỗ Gia", role: "MEMBER" },
      ].map((person) => {
        const role = byKey(person.role);
        return { id: person.id, email: person.email, name: person.name, role: role.key, roleId: role.id, roleName: role.name, roleRank: role.rank, status: "ACTIVE", createdAt: "2026-10-01T08:00:00Z", lastLoginAt: "2026-11-23T09:30:00Z" };
      });
      return json(route, { items: people, page: 0, size: 50, total: people.length });
    }
    if (path.startsWith("/admin/users/")) return json(route, {});
    if (path === "/admin/invites" && method === "GET") return json(route, [{ id: "i1", email: "moi@example.com", role: "COMMUNITY_REVIEWER", roleName: "Người duyệt cộng đồng", expiresAt: "2026-12-01T00:00:00Z" }]);
    if (path === "/admin/invites" && method === "POST") return json(route, { id: "i2", email: body.email, role: "MEMBER", roleName: "Member", expiresAt: "2026-12-01T00:00:00Z", link: "http://localhost/invite/abc" }, 201);
    if (path === "/admin/contributions") return json(route, { items: [{ id: "c1", type: "QUESTION", locale: "vi", title: "Vì sao HashMap không thread-safe?", body: "", status: "PENDING", createdAt: "2026-11-20T00:00:00Z", authorName: "Hà" }], page: 0, size: 20, total: 1 });
    if (path === "/admin/settings") return json(route, { signupMode: "OPEN" });
    if (path.startsWith("/admin/audit")) return json(route, { items: [], page: 0, size: 20, total: 0 });
    if (path.startsWith("/progress") || path.startsWith("/me/")) return json(route, {});
    return json(route, {});
  });
  return state;
}
