// API giả tối thiểu cho proxy.ts khi không chạy Spring Boot (check-gate, e2e):
//   GET  /api/auth/session  204 nếu cookie SESSION bắt đầu bằng "valid-" hoặc là "e2e", ngược lại 401
//   GET  /api/me            hồ sơ của phiên hợp lệ (để khung app hiện người dùng), 401 nếu không
//   POST /__mock/down       giả API sập (mọi request trả 503) / POST /__mock/up để bật lại
//   GET  /api/internal/content/status   bản đồ trạng thái nội dung (cần X-Content-Token = CONTENT_TOKEN, mặc định "check-gate")
//   PUT  /api/internal/content/catalog  nhận danh mục Markdown (chỉ nhớ hash)
//   POST /__mock/content    đặt các dòng trạng thái [{type, slug, lang, status, featured, publishAt}] (version tăng)
//   Phiên "valid-admin-…" có quyền content.manage (xem trước mục ẩn) và bypass Pro; "valid-pro-…" là Pro;
//   "valid-limit-…" là Pro đã hết hạn mức câu pro hôm nay; "valid-owner-…" là chủ site (bypass, có cờ tính năng chưa ra mắt
//   reviewPr + incidentLabs; reviewPr cũng mở Sổ tay); mọi phiên "valid-…" khác là MEMBER.
//   GET  /api/notebooks/entitlements  sổ tay đã mua: chủ site đủ cả bộ (trừ "valid-owner-nobooks-…": chưa mua gì); "valid-nb-<id>-…" có cuốn <id>; phiên khác rỗng
//   POST /api/internal/pro/views  ghi lượt xem câu pro (cần X-Content-Token): 200 Pro, 429 daily_limit, 403 pro_required
//   GET  /__mock/views            các lượt đã ghi (check-gate kiểm proxy có ghi trước khi trả trang)
//   GET  /api/shares/<mã>         thẻ kết quả: lvlfree… bản miễn phí (chỉ mảng yếu nhất), deleted… đã xoá (410), khác 404
//   GET  /api/menu                menu sidebar của khách (như prod: Sổ tay, Kiểm tra trình độ đã ra mắt), layout đọc ở server
//   GET  /api/pro/plans           bảng giá công khai (không cần phiên), kèm số thật proof (một số dưới 20 để kiểm bị ẩn)
//   GET  /api/pro/status          gói, giá (kèm ưu đãi), thanh toán đang mở
//   POST /api/pro/trial/mock      buổi Phỏng vấn thử: 200 Pro, 403 pro_required (thành viên coi như hết lượt thử)
//   POST /api/internal/pro/trials lượt thử chạy code Pro (SQL / bài dự án): 200 Pro hoặc "valid-trial-…", 403 pro_required
//   POST /api/internal/funnel     bảng mời Pro khách thấy (204)
//   POST /api/internal/pro/post-reads  đọc đủ bài Pro: Pro / admin 200; "valid-trial-…" có 3 lượt đọc thử / ngày (mỗi bài
//                                 một lần, peek không trừ lượt), bài pro_only luôn 403; thành viên khác 403 pro_required
//   GET  /__mock/post-reads       các lượt đọc thử đã trừ (check-gate kiểm prefetch / RSC không trừ lượt)
//   GET  /api/courses/ewallet[/chapters/<n>]  khoá học giả theo phiên "valid-course-…" (scripts/lib/mock-course.mjs)
//   GET  /api/level-test/enabled  Kiểm tra trình độ đã ra mắt cho mọi người, như prod
//   GET  /api/duels/duefnd|duerev, /api/level-test/attempts/reporta1/report  trận đấu và bài test giả (scripts/lib/mock-quiz-results.mjs)
//   GET  /api/features/launched   chỉ khi MOCK_COURSE_LAUNCHED=1: khoá học đã ra mắt cho Mọi người
//   GET  /api/banners              chỉ khi MOCK_BANNER=1: có thanh thông báo đầu trang. Chạy cả bộ e2e thì tắt: vài bài đo vị trí khi trang chưa có thanh
// Chạy: node scripts/mock-session-api.mjs [port]   (mặc định 4790)
import http from "node:http";
import { mockCourse } from "./lib/mock-course.mjs";
import { mockQuizResults } from "./lib/mock-quiz-results.mjs";

const landings = [];

// PRO_3M có giá báo trước (nextPriceVnd từ nextPriceFrom) để trang Chính sách gói vẽ bảng "Giá từ …".
const MOCK_PLANS = [
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 79000, months: 3, promo: { priceVnd: 49000, remaining: 100, endsAt: null }, nextPriceVnd: 149000, nextPriceFrom: "2026-12-31T17:00:00Z" },
  { code: "PRO_12M", name: "Pro 12 tháng", priceVnd: 199000, months: 12, promo: null },
  { code: "MAX_1M", name: "Pro Max 1 tháng", priceVnd: 99000, months: 1, promo: null, tier: "MAX" },
];

const menuItem = (key, group, labelVi, labelEn, path, icon) => ({ key, group, labelVi, labelEn, path, icon, badge: null, audience: "ALL", flag: null });
export const GUEST_MENU = [
  menuItem("roadmap", "main", "Lộ trình", "Roadmap", "/roadmap/", "map"),
  menuItem("exercises", "main", "Luyện tập", "Practice", "/practice/", "code"),
  menuItem("interview", "main", "Phỏng vấn", "Interview", "/interview/", "messages-square"),
  menuItem("course", "main", "Khoá học", "Course", "/courses/", "wallet"),
  menuItem("posts", "main", "Thư viện", "Library", "/posts/", "library-big"),
  menuItem("pro", "main", "Gói Pro", "Pro plans", "/pro/", "crown"),
  menuItem("progress", "mine", "Tiến độ", "Progress", "/me/", "trending-up"),
  menuItem("plan", "mine", "Lộ trình ôn", "Prep plan", "/me/plan/", "calendar-check"),
  menuItem("saved", "mine", "Đã lưu", "Saved", "/me/saved/", "bookmark"),
  menuItem("boards", "mine", "Bảng của tôi", "My boards", "/me/boards/", "square-kanban"),
  menuItem("projects", "mine", "Dự án của tôi", "My projects", "/me/projects/", "folder-git"),
];

const port = Number(process.argv[2] ?? process.env.MOCK_API_PORT ?? 4790);
let isDown = false;
const contentToken = process.env.CONTENT_TOKEN ?? "check-gate";
let content = { revision: 0, catalogHash: null, items: [] };

function readBody(request) {
  return new Promise((resolve) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

function sessionOf(request) {
  const match = (request.headers.cookie ?? "").match(/(?:^|;\s*)SESSION=([^;]+)/);
  return match?.[1];
}
const isValid = (session) => Boolean(session) && (session === "e2e" || session.startsWith("valid-"));
const isOwner = (session) => Boolean(session) && session.startsWith("valid-owner");
const tierOf = (session) => (isOwner(session) || session.startsWith("valid-admin") || session.startsWith("valid-pro") || session.startsWith("valid-limit") ? "PRO" : "MEMBER");
const views = [];
const postReads = [];
const trialLeft = (session) => 3 - postReads.filter((read) => read.session === session).length;

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://mock");
  if (url.pathname === "/__mock/content") {
    content = { ...content, revision: content.revision + 1, items: JSON.parse((await readBody(request)) || "[]") };
    response.writeHead(204).end();
    return;
  }
  if (url.pathname === "/__mock/post-reads") {
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(postReads));
    return;
  }
  if (url.pathname === "/__mock/views") {
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(views));
    return;
  }
  if (url.pathname === "/__mock/down" || url.pathname === "/__mock/up") {
    isDown = url.pathname === "/__mock/down";
    response.writeHead(204).end();
    return;
  }
  if (isDown) {
    response.writeHead(503, { "Content-Type": "application/json" }).end('{"error":"unavailable"}');
    return;
  }
  if (url.pathname.startsWith("/api/internal/content/")) {
    if (request.headers["x-content-token"] !== contentToken) {
      response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
      return;
    }
    if (url.pathname.endsWith("/catalog")) {
      const body = JSON.parse((await readBody(request)) || "{}");
      const changed = body.hash !== content.catalogHash;
      content = { ...content, catalogHash: body.hash };
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ changed }));
      return;
    }
    const etag = `"${content.revision}:${content.catalogHash ?? ""}"`;
    if (request.headers["if-none-match"] === etag) {
      response.writeHead(304, { ETag: etag }).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json", ETag: etag, "Cache-Control": "no-store" }).end(JSON.stringify({ version: `${content.revision}.0`, catalogHash: content.catalogHash, items: content.items }));
    return;
  }
  const session = sessionOf(request);
  if (url.pathname === "/api/auth/session") {
    if (!isValid(session)) {
      response.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end('{"error":"unauthenticated"}');
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify({ tier: tierOf(session), bypass: session.startsWith("valid-admin") || isOwner(session), ...(isOwner(session) ? { reviewPr: true, incidentLabs: true, notebook: true } : {}), ...(session.startsWith("valid-course-") ? { course: true } : {}), ...(session.startsWith("valid-pet-") ? { petGarden: true } : {}) }));
    return;
  }
  const course = mockCourse(url, session);
  if (course) {
    response.writeHead(course.status, { "Content-Type": "application/json", "Cache-Control": "private, no-store" }).end(JSON.stringify(course.body));
    return;
  }
  if (url.pathname === "/api/features/launched" && process.env.MOCK_COURSE_LAUNCHED === "1") {
    response.writeHead(200, { "Content-Type": "application/json" }).end('{"everyone":["course","notebook"],"members":[]}');
    return;
  }
  if (url.pathname === "/api/internal/pro/views" && request.method === "POST") {
    const body = JSON.parse((await readBody(request)) || "{}");
    if (request.headers["x-content-token"] !== contentToken || !isValid(session)) {
      response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
      return;
    }
    if (tierOf(session) !== "PRO") {
      response.writeHead(403, { "Content-Type": "application/json" }).end('{"error":"pro_required"}');
      return;
    }
    if (session.startsWith("valid-limit")) {
      response.writeHead(429, { "Content-Type": "application/json", "Retry-After": "3600" }).end(JSON.stringify({ error: "daily_limit", resetAt: new Date(Date.now() + 3_600_000).toISOString() }));
      return;
    }
    views.push({ session, ...body });
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ allowed: true, count: views.length, limit: 60 }));
    return;
  }
  // Lượt thử chạy code Pro cho chấm SQL pro / bài dự án pro: Pro luôn được; thành viên "valid-trial-…" còn lượt (bài pro);
  // thành viên khác coi như đã hết lượt; bài pro_only chỉ Pro.
  if (url.pathname === "/api/internal/pro/trials" && request.method === "POST") {
    const body = JSON.parse((await readBody(request)) || "{}");
    if (request.headers["x-content-token"] !== contentToken || !isValid(session)) return void response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
    if (tierOf(session) === "PRO") return void response.writeHead(200, { "Content-Type": "application/json" }).end('{"allowed":true,"pro":true}');
    if (body.access === "pro_only" || !session.startsWith("valid-trial")) return void response.writeHead(403, { "Content-Type": "application/json" }).end('{"error":"pro_required"}');
    response.writeHead(200, { "Content-Type": "application/json" }).end('{"allowed":true,"pro":false,"remaining":2}');
    return;
  }
  if (url.pathname === "/api/internal/pro/post-reads" && request.method === "POST") {
    const body = JSON.parse((await readBody(request)) || "{}");
    const json = { "Content-Type": "application/json" };
    if (request.headers["x-content-token"] !== contentToken || !isValid(session)) return void response.writeHead(401, json).end('{"error":"unauthenticated"}');
    if (tierOf(session) === "PRO") return void response.writeHead(200, json).end('{"allowed":true,"pro":true}');
    const isTrial = session.startsWith("valid-trial");
    const unlocked = postReads.some((read) => read.session === session && read.post === body.post);
    if (!isTrial || body.access === "pro_only" || (!unlocked && (body.peek || trialLeft(session) <= 0))) return void response.writeHead(403, json).end('{"error":"pro_required"}');
    if (!unlocked) postReads.push({ session, post: body.post });
    response.writeHead(200, json).end(JSON.stringify({ allowed: true, pro: false, remaining: trialLeft(session), limit: 3 }));
    return;
  }
  // Phễu: bảng mời Pro mà khách thấy (proxy gọi kèm X-Content-Token).
  if (url.pathname === "/api/internal/funnel" && request.method === "POST") {
    await readBody(request);
    response.writeHead(204).end();
    return;
  }
  // Buổi Phỏng vấn thử: Pro luôn được; thành viên ở API giả coi như đã dùng hết lượt thử hôm nay.
  if (url.pathname === "/api/pro/trial/mock" && request.method === "POST") {
    if (!isValid(session)) return void response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
    if (tierOf(session) !== "PRO") return void response.writeHead(403, { "Content-Type": "application/json" }).end('{"error":"pro_required"}');
    response.writeHead(200, { "Content-Type": "application/json" }).end('{"pro":true,"used":0,"limit":0,"remaining":0}');
    return;
  }
  // Đếm lượt vào theo nguồn (beacon trình duyệt POST /api/landings); GET /__mock/landings để kiểm.
  if ((url.pathname === "/api/landings" || url.pathname === "/api/internal/landings") && request.method === "POST") {
    let body = "";
    for await (const chunk of request) body += chunk;
    landings.push(JSON.parse(body || "{}").source);
    response.writeHead(204).end();
    return;
  }
  if (url.pathname === "/__mock/landings") {
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(landings));
    return;
  }
  // Thẻ kết quả /s/<mã>/ (e2e share-card): "lvlfree…" là thẻ Kiểm tra trình độ bản miễn phí, "deleted…" chủ nhân đã xoá (410).
  const shareMatch = /^\/api\/shares\/([a-z0-9]{16})$/.exec(url.pathname);
  if (shareMatch && request.method === "GET") {
    const id = shareMatch[1];
    if (id.startsWith("deleted")) {
      response.writeHead(410, { "Content-Type": "application/problem+json" }).end(JSON.stringify({ status: 410, detail: "This card was deleted by its owner" }));
      return;
    }
    if (id.startsWith("lvlfree")) {
      const weakArea = { area: "concurrency", correct: 1, total: 4, percent: 25 };
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id, kind: "level_test", lang: "vi", displayName: "Duy N.", createdAt: "2026-12-13T08:00:00Z", aiGrade: null, levelTest: { level: "middle", score: 62, verified: true, areas: [], weakArea } }));
      return;
    }
    response.writeHead(404).end();
    return;
  }
  // Bảng giá công khai (/pro): không cần phiên.
  if (url.pathname === "/api/banners" && process.env.MOCK_BANNER === "1") {
    const endsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const banners = [
      { id: 901, textVi: "Thử 8 câu Java backend trong 3 phút, không cần đăng nhập. Xem ngay bạn gần Junior hay Middle hơn", textEn: "Try 8 Java backend questions in 3 minutes, no login needed", link: "/level-test/quick/", endsAt: null, audiences: ["GUEST"] },
      { id: 902, textVi: "Giá Noel: Pro 3 tháng 59.000đ với mã NOEL69K", textEn: "Christmas price: Pro 3 months for 59.000đ with code NOEL69K", link: "/me/pro/?plan=PRO_3M&voucher=NOEL69K", endsAt, audiences: ["FREE"] },
    ];
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ banners }));
    return;
  }
  if (url.pathname === "/api/site-owner" && process.env.MOCK_SITE_OWNER === "1") {
    const owner = { name: "Nguyễn Văn Mẫu", address: "Số 1 đường Mẫu, phường Mẫu, thành phố Cần Thơ", taxCode: "000000000000", phone: "0900 000 000" };
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(owner));
    return;
  }
  if (url.pathname === "/api/menu") {
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ items: GUEST_MENU }));
    return;
  }
  if (url.pathname === "/api/pro/plans") {
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify({ paymentsEnabled: true, plans: MOCK_PLANS, proof: { members: 1250, gradedThisWeek: 340, passedThisWeek: 12, paidMembers: 64 } }));
    return;
  }
  if (url.pathname === "/api/pro/status" && isValid(session)) {
    const tier = tierOf(session);
    response.writeHead(200, { "Content-Type": "application/json" }).end(
      JSON.stringify({
        tier,
        bypass: session.startsWith("valid-admin"),
        entitlement: tier === "PRO" ? { source: "MANUAL", startsAt: new Date().toISOString(), expiresAt: null } : null,
        request: null,
        paymentsEnabled: true,
        order: null,
        plans: MOCK_PLANS,
        // Chỉ phiên "valid-trial-…" có lượt thử (bài Pro); phiên thành viên khác giữ như API cũ (không có trường trial).
        ...(session.startsWith("valid-trial") ? { trial: { answers: { used: 3, limit: 3, remaining: 0 }, code: { used: 3, limit: 3, remaining: 0 }, mock: { used: 1, limit: 1, remaining: 0 }, posts: { used: 3 - trialLeft(session), limit: 3, remaining: trialLeft(session) }, resetAt: new Date(Date.now() + 3_600_000).toISOString() } } : {}),
      }),
    );
    return;
  }
  if (url.pathname === "/api/notebooks/entitlements") {
    if (!isValid(session)) {
      response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
      return;
    }
    const bought = session.match(/^valid-nb-([a-z-]+?)-[a-z0-9]+$/)?.[1];
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ notebooks: bought ? [bought] : [], all: isOwner(session) && !session.includes("-nobooks"), comboPriceVnd: 199000 }));
    return;
  }
  if (url.pathname === "/api/level-test/enabled") {
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end('{"enabled":true}');
    return;
  }
  const quizResults = isValid(session) ? mockQuizResults(url.pathname) : null;
  if (quizResults) {
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(quizResults));
    return;
  }
  if (url.pathname === "/api/me" && isValid(session)) {
    const isAdmin = session.startsWith("valid-admin") || isOwner(session);
    const tier = tierOf(session);
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: 1, email: tier === "PRO" ? "pro@example.com" : "member@example.com", name: tier === "PRO" ? "Pro" : "Member", role: isAdmin ? { key: "ADMIN", name: "Admin", rank: 80 } : { key: "MEMBER", name: "Member", rank: 10 }, permissions: isAdmin ? ["content.manage", "members.approve"] : [], tier, bypass: isAdmin, proExpiresAt: null, ...(isOwner(session) ? { features: { reviewPr: true } } : {}) }));
    return;
  }
  response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
});

server.listen(port, "127.0.0.1", () => console.log(`mock session API on http://127.0.0.1:${port}`));
