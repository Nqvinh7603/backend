import { defineConfig, devices } from "@playwright/test";

// Kiểm giao diện với API giả (e2e/mock-api.ts chặn /api/** trong trình duyệt), không cần Spring Boot.
// Chạy: npx playwright install chromium (lần đầu), rồi npm run test:e2e.
const port = Number(process.env.E2E_PORT ?? 4380);

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"], locale: "vi-VN" },
  webServer: {
    command: `npx next dev -p ${port}`,
    url: `http://localhost:${port}/login/`,
    reuseExistingServer: true,
    timeout: 180_000,
    // API_ORIGIN trỏ vào cổng không có gì: mọi /api đều phải bị chặn bởi route giả.
    env: { API_ORIGIN: "http://127.0.0.1:9" },
  },
});
