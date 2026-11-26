// API giả tối thiểu cho proxy.ts khi không chạy Spring Boot (check-gate, e2e):
//   GET  /api/auth/session  204 nếu cookie SESSION bắt đầu bằng "valid-" hoặc là "e2e", ngược lại 401
//   GET  /api/me            hồ sơ của phiên hợp lệ (để khung app hiện người dùng), 401 nếu không
//   POST /__mock/down       giả API sập (mọi request trả 503) / POST /__mock/up để bật lại
//   GET  /api/internal/content/status   bản đồ trạng thái nội dung (cần X-Content-Token = CONTENT_TOKEN, mặc định "check-gate")
//   PUT  /api/internal/content/catalog  nhận danh mục Markdown (chỉ nhớ hash)
//   POST /__mock/content    đặt các dòng trạng thái [{type, slug, lang, status, featured, publishAt}] (version tăng)
//   Phiên "valid-admin-…" có quyền content.manage (xem trước mục ẩn).
// Chạy: node scripts/mock-session-api.mjs [port]   (mặc định 4790)
import http from "node:http";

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

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://mock");
  if (url.pathname === "/__mock/content") {
    content = { ...content, revision: content.revision + 1, items: JSON.parse((await readBody(request)) || "[]") };
    response.writeHead(204).end();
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
    response.writeHead(isValid(session) ? 204 : 401, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(isValid(session) ? undefined : '{"error":"unauthenticated"}');
    return;
  }
  if (url.pathname === "/api/me" && isValid(session)) {
    const isAdmin = session.startsWith("valid-admin");
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: 1, email: "member@example.com", name: "Member", role: isAdmin ? { key: "ADMIN", name: "Admin", rank: 80 } : { key: "MEMBER", name: "Member", rank: 10 }, permissions: isAdmin ? ["content.manage"] : [] }));
    return;
  }
  response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
});

server.listen(port, "127.0.0.1", () => console.log(`mock session API on http://127.0.0.1:${port}`));
