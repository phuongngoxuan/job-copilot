import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { mockProfileApi, REJECTED_SKILL } from "./fixtures/profile";
import { snap } from "./helpers";

// T-020b acceptance: form lưu/đọc được, lỗi validate hiển thị; 4 ảnh cho ui-reviewer.

async function open(page: Page, mode: "data" | "empty" | "error" = "data"): Promise<void> {
  // Shell (badge Inbox) có thể gọi /api/jobs → mock luôn cho khỏi lỗi console.
  await mockJobsApi(page);
  await mockProfileApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/settings");
}

async function waitForForm(page: Page): Promise<void> {
  await expect(page.getByRole("button", { name: "Lưu hồ sơ" })).toBeVisible();
}

test("đọc hồ sơ đã lưu: kỹ năng, lương, địa điểm hiện trong form", async ({ page }) => {
  await open(page);
  await waitForForm(page);
  await expect(page.getByLabel("Lương mong muốn tối thiểu")).toHaveValue("35");
  const skills = page.getByRole("list", { name: "Kỹ năng đã thêm" });
  await expect(skills.getByRole("listitem")).toHaveCount(3);
  await expect(skills.getByText("nodejs")).toBeVisible();
  await expect(page.getByText("Hà Nội", { exact: true })).toBeVisible();
  await expect(page.getByLabel("CV (dán text)")).toHaveValue(/Node.js\/React/);
});

test("sửa rồi lưu: PUT gửi toàn bộ hồ sơ, form hiện bản server đã normalize", async ({ page }) => {
  await open(page);
  await waitForForm(page);

  await page.getByLabel("Lương mong muốn tối thiểu").fill("40");
  await page.getByLabel("Thêm kỹ năng").fill("FastAPI");
  await page.getByLabel("Thêm kỹ năng").press("Enter");
  const location = page.getByRole("textbox", { name: "Địa điểm" });
  await location.fill("Đà Nẵng");
  await location.press("Enter");
  await page.getByRole("button", { name: "Xoá Remote" }).click();

  const put = page.waitForRequest((r) => r.method() === "PUT" && r.url().endsWith("/api/profile"));
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  const body = (await put).postDataJSON() as Record<string, unknown>;
  expect(body.salary_expect_min).toBe(40);
  expect(body.preferred_locations).toEqual(["Hà Nội", "Đà Nẵng"]);
  expect(body.skills).toContainEqual({ name: "FastAPI", level: 3 });

  await expect(page.getByText("Đã lưu hồ sơ")).toBeVisible();
  // Mock normalize tên kỹ năng thành chữ thường → form hiện đúng bản đã lưu.
  await expect(
    page.getByRole("list", { name: "Kỹ năng đã thêm" }).getByText("fastapi", { exact: true }),
  ).toBeVisible();
});

test("lương ≤ 0 → lỗi dưới ô, không gửi PUT", async ({ page }) => {
  await open(page);
  await waitForForm(page);
  let putCount = 0;
  page.on("request", (r) => {
    if (r.method() === "PUT") putCount += 1;
  });

  const salary = page.getByLabel("Lương mong muốn tối thiểu");
  await salary.fill("0");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(salary).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText(/lớn hơn 0/)).toBeVisible();
  await expect(salary).toBeFocused();
  await page.screenshot({ path: "test-results/screens/settings-invalid-desktop-light.png" });
  expect(putCount).toBe(0);
});

test("server trả 422 → lỗi hiện ở phần Kỹ năng", async ({ page }) => {
  await open(page);
  await waitForForm(page);
  await page.getByLabel("Thêm kỹ năng").fill(REJECTED_SKILL);
  await page.getByLabel("Thêm kỹ năng").press("Enter");
  await page.getByRole("button", { name: "Lưu hồ sơ" }).click();
  await expect(page.getByText(/Kỹ năng không hợp lệ/)).toBeVisible();
});

test("chưa có hồ sơ → gợi ý bắt đầu, form trống", async ({ page }) => {
  await open(page, "empty");
  await waitForForm(page);
  await expect(page.getByText("Chưa có hồ sơ")).toBeVisible();
  await expect(page.getByLabel("Lương mong muốn tối thiểu")).toHaveValue("");
  await page.screenshot({ path: "test-results/screens/settings-empty-desktop-light.png" });
});

test("lỗi tải hồ sơ → Thử lại", async ({ page }) => {
  await open(page, "error");
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: "test-results/screens/settings-error-desktop-light.png" });
});

test("settings 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "settings", { ready: waitForForm });
});

test("cuối form (CV, dealbreakers) + thanh lưu dính đáy sát mép", async ({ page }) => {
  await open(page);
  await waitForForm(page);
  // Chưa cuộn = thanh đang "dính": nút Lưu chỉ cách đáy đúng padding p-4 (16px) của thanh,
  // không có thêm khe 24px của <main> để nội dung lọt qua bên dưới.
  const bar = await page.getByRole("button", { name: "Lưu hồ sơ" }).boundingBox();
  const viewport = page.viewportSize();
  expect(bar && viewport && viewport.height - (bar.y + bar.height)).toBeLessThanOrEqual(17);

  // <main> cuộn bên trong nên ảnh fullPage chỉ thấy phần đầu → cuộn main rồi chụp riêng.
  await page.locator("main").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.screenshot({ path: "test-results/screens/settings-bottom-desktop-light.png" });
});
