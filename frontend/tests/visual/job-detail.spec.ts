import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { snap } from "./helpers";

// T-017 acceptance: hover red flag thấy trích dẫn; JD gốc thu gọn/mở; nút trạng thái hoạt động;
// cùng 4 ảnh (1280/375 × light/dark) + trạng thái lỗi/không tìm thấy cho ui-reviewer.

const TITLE = "Senior Node.js Developer";
const QUOTE = "sẵn sàng OT vào thứ 7 khi dự án gấp";

async function waitForDetail(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { level: 2, name: TITLE })).toBeVisible();
}

test("red flag: hover (và focus bàn phím) thấy trích dẫn nguyên văn từ JD", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/2");
  await waitForDetail(page);

  const flag = page.getByText("OT thường xuyên cuối tuần", { exact: true });
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await flag.hover();
  await expect(page.getByRole("tooltip")).toContainText(QUOTE);
  // Chờ fade-in xong, nếu không ảnh chụp tooltip bị mờ.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
  );
  await page.screenshot({ path: "test-results/screens/job-detail-flag-tooltip-desktop-light.png" });

  // Không có chuột vẫn đọc được trích dẫn: flag nhận focus bằng Tab.
  // (Escape để đóng: Playwright "dịch chuyển" chuột tức thời, Radix giữ tooltip trong vùng
  // grace của hoverable content nên mouse.move không chắc chắn đóng được.)
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await flag.focus();
  await expect(page.getByRole("tooltip")).toContainText(QUOTE);
});

test("JD gốc thu gọn mặc định, bấm để mở rồi thu lại", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/2");
  await waitForDetail(page);

  const toggle = page.getByRole("button", { name: "JD gốc" });
  const rawLine = page.getByText("4+ năm kinh nghiệm Node.js", { exact: false });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(rawLine).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(rawLine).toBeVisible();

  await toggle.click();
  await expect(rawLine).toBeHidden();
});

test("nút trạng thái: Lưu → PATCH saved, nút đổi thành Đã lưu; Về Mới → PATCH new", async ({
  page,
}) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/2");
  await waitForDetail(page);

  const save = page.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith("/api/jobs/2"));
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  expect((await save).postDataJSON()).toEqual({ status: "saved" });
  // Trang tải lại JD sau PATCH: nút phản ánh trạng thái mới từ server.
  await expect(page.getByRole("button", { name: "Đã lưu" })).toBeDisabled();

  const reset = page.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith("/api/jobs/2"));
  await page.getByRole("button", { name: "Về Mới" }).click();
  expect((await reset).postDataJSON()).toEqual({ status: "new" });
  await expect(page.getByRole("button", { name: "Lưu", exact: true })).toBeEnabled();
});

test("phím tắt S/X trên trang chi tiết", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/2");
  await waitForDetail(page);

  const ignore = page.waitForRequest((r) => r.method() === "PATCH" && r.url().endsWith("/api/jobs/2"));
  await page.keyboard.press("x");
  expect((await ignore).postDataJSON()).toEqual({ status: "ignored" });
  await expect(page.getByRole("button", { name: "Đã bỏ qua" })).toBeDisabled();
});

test("điểm thành phần hiện — khi chưa có scoring", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/2");
  await waitForDetail(page);

  const breakdown = page.getByRole("region", { name: "Điểm thành phần" });
  for (const label of ["Kỹ năng", "Lương", "Level", "Địa điểm", "Công ty", "Red flag"]) {
    await expect(breakdown.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(breakdown.getByText("—")).toHaveCount(6);
});

test("job detail 1280/375 × light/dark", async ({ page }) => {
  await mockJobsApi(page);
  await page.goto("/jobs/2");
  await snap(page, "job-detail", { ready: waitForDetail });
});

test("JD không tồn tại → thông báo + quay về Inbox; lỗi máy chủ → Thử lại", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs/999");
  await expect(page.getByText("Không tìm thấy JD")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/job-detail-notfound-desktop-light.png" });
  await page.getByRole("link", { name: "Về Inbox" }).click();
  await expect(page).toHaveURL(/\/jobs$/);

  await page.unrouteAll();
  await mockJobsApi(page, "error");
  await page.goto("/jobs/2");
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: "test-results/screens/job-detail-error-desktop-light.png" });
});
