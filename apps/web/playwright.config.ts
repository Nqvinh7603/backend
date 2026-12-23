import { defineConfig, devices } from "@playwright/test";

// Kiểm giao diện với API giả (e2e/mock-api.ts chặn /api/** trong trình duyệt), không cần Spring Boot.
// Chạy: npx playwright install chromium (lần đầu), rồi npm run test:e2e.
const port = Number(process.env.E2E_PORT ?? 4380);
const mockPort = Number(process.env.E2E_MOCK_API_PORT ?? 4381);

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"], locale: "vi-VN" },
  webServer: [
    {
      // proxy.ts hỏi /api/auth/session ở server trước khi trả trang cần đăng nhập: API giả này nhận cookie SESSION=e2e.
      command: `node scripts/mock-session-api.mjs ${mockPort}`,
      url: `http://127.0.0.1:${mockPort}/__mock/up`,
      reuseExistingServer: true,
      // Khách xem được khoá học giả (e2e/course.e2e.ts).
      env: { MOCK_COURSE_LAUNCHED: "1" },
    },
    {
      command: `npx next dev -p ${port}`,
      url: `http://localhost:${port}/login/`,
      reuseExistingServer: true,
      timeout: 180_000,
      // Mọi /api từ trình duyệt bị chặn bởi route giả (e2e/mock-api.ts); chỉ proxy ở server gọi API giả ở trên.
      env: { API_ORIGIN: `http://127.0.0.1:${mockPort}` },
    },
  ],
});
