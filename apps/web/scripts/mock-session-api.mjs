// API giả tối thiểu cho proxy.ts khi không chạy Spring Boot (check-gate, e2e):
//   GET  /api/auth/session  204 nếu cookie SESSION bắt đầu bằng "valid-" hoặc là "e2e", ngược lại 401
//   GET  /api/me            hồ sơ của phiên hợp lệ (để khung app hiện người dùng), 401 nếu không
//   POST /__mock/down       giả API sập (mọi request trả 503) / POST /__mock/up để bật lại
// Chạy: node scripts/mock-session-api.mjs [port]   (mặc định 4790)
import http from "node:http";

const port = Number(process.argv[2] ?? process.env.MOCK_API_PORT ?? 4790);
let isDown = false;

function sessionOf(request) {
  const match = (request.headers.cookie ?? "").match(/(?:^|;\s*)SESSION=([^;]+)/);
  return match?.[1];
}
const isValid = (session) => Boolean(session) && (session === "e2e" || session.startsWith("valid-"));

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://mock");
  if (url.pathname === "/__mock/down" || url.pathname === "/__mock/up") {
    isDown = url.pathname === "/__mock/down";
    response.writeHead(204).end();
    return;
  }
  if (isDown) {
    response.writeHead(503, { "Content-Type": "application/json" }).end('{"error":"unavailable"}');
    return;
  }
  const session = sessionOf(request);
  if (url.pathname === "/api/auth/session") {
    response.writeHead(isValid(session) ? 204 : 401, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(isValid(session) ? undefined : '{"error":"unauthenticated"}');
    return;
  }
  if (url.pathname === "/api/me" && isValid(session)) {
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id: 1, email: "member@example.com", name: "Member", role: { key: "MEMBER", name: "Member", rank: 10 }, permissions: [] }));
    return;
  }
  response.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"unauthenticated"}');
});

server.listen(port, "127.0.0.1", () => console.log(`mock session API on http://127.0.0.1:${port}`));
