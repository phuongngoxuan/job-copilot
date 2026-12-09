import { defineConfig, devices } from "@playwright/test";

// autorun-plan.md mục 1b: máy yếu, chỉ chạy 1 worker, không song song việc nặng.
// Chỉ dùng chromium (tiết kiệm dung lượng/thời gian cài trên máy này).
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Mỗi lần `snap` reload trang 4 lần (2 viewport × 2 theme). Trên máy yếu, lần đầu Vite
  // dev server phải compile cả app nên `goto` đầu tiên có thể mất > 30s (mặc định).
  // Đặt global (không theo từng spec) vì spec nào chạy đầu tiên cũng gặp lần compile đó.
  timeout: 120_000,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 5173 --strictPort",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
