import { expect, test, type Page } from "@playwright/test";
import { mockTodayPage } from "./fixtures/today";
import { snap } from "./helpers";

// T-003 acceptance: chụp 4 ảnh shell (1280/375 x light/dark) để tự xem lại
// bằng mắt (CLAUDE.md Definition of Done) và cho ui-reviewer duyệt.
// Từ T-005a dùng helper chung `snap` — tên ảnh giữ nguyên `shell-<viewport>-<theme>.png`.

async function waitForShell(page: Page): Promise<void> {
  // Topbar (tiêu đề trang) luôn hiện ở mọi viewport — sidebar thì không
  // (mobile ẩn, thay bằng drawer qua nút menu), nên dùng topbar để chờ.
  await expect(
    page.getByRole("heading", { name: "Hôm nay", exact: true }),
  ).toBeVisible();
}

test("shell 1280/375 × light/dark", async ({ page }) => {
  // "/" là trang Hôm nay (T-028b) gọi 5 API — mock để ảnh shell không đầy thông báo lỗi.
  await mockTodayPage(page);
  await page.goto("/");
  await snap(page, "shell", { ready: waitForShell });
});
