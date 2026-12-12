import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { mockStatsApi, type StatsMode } from "./fixtures/stats";
import { snap } from "./helpers";

// T-026b acceptance: trang Thị trường hiển thị đúng số của API mock.

async function open(page: Page, mode: StatsMode = "data", path = "/market") {
  // Shell (badge Inbox) gọi /api/jobs → mock luôn cho khỏi lỗi console.
  await mockJobsApi(page);
  const api = await mockStatsApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(path);
  return api;
}

const skillsChart = (page: Page) => page.getByRole("list", { name: "Top kỹ năng được yêu cầu" });

async function waitForCharts(page: Page): Promise<void> {
  // Lần goto đầu tiên Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(skillsChart(page).getByRole("listitem").first()).toBeVisible({ timeout: 20_000 });
}

test("top kỹ năng: đúng % và số JD, kỹ năng đã có được đánh dấu", async ({ page }) => {
  await open(page);
  await waitForCharts(page);
  const python = skillsChart(page).getByRole("listitem").filter({ hasText: "python" });
  await expect(python).toContainText("75%");
  await expect(python).toContainText("30 JD");
  await expect(python).toContainText("Đã có");
  const docker = skillsChart(page).getByRole("listitem").filter({ hasText: "docker" });
  await expect(docker).toContainText("55%");
  await expect(docker).not.toContainText("Đã có");
  await expect(page.getByText("40 JD trong 8 tuần")).toBeVisible();
});

test("hình thức làm việc và loại công ty: đúng % từng giá trị", async ({ page }) => {
  await open(page);
  await waitForCharts(page);
  const workMode = page.getByRole("list", { name: "Hình thức làm việc" });
  await expect(workMode.getByRole("listitem").filter({ hasText: "Hybrid" })).toContainText("50%");
  await expect(workMode.getByRole("listitem").filter({ hasText: "Onsite" })).toContainText("30%");
  await expect(workMode.getByRole("listitem").filter({ hasText: "Không rõ" })).toContainText("5%");
  const company = page.getByRole("list", { name: "Loại công ty" });
  await expect(company.getByRole("listitem").filter({ hasText: "Product" })).toContainText("40%");
  await expect(company.getByRole("listitem").filter({ hasText: "Ngân hàng" })).toContainText("10%");
});

test("Nên học tiếp: 3 kỹ năng thiếu kèm % JD điểm ≥ 65", async ({ page }) => {
  await open(page);
  const card = page.getByRole("region", { name: "Nên học tiếp" });
  await expect(card.getByRole("listitem")).toHaveCount(3, { timeout: 20_000 });
  await expect(card.getByRole("listitem").first()).toContainText("docker");
  await expect(card.getByRole("listitem").first()).toContainText("58%");
});

test("Nên học tiếp: chưa có JD điểm cao → nói rõ thay vì 0%", async ({ page }) => {
  await open(page, "no-high-score");
  const card = page.getByRole("region", { name: "Nên học tiếp" });
  await expect(card.getByText(/chưa có JD điểm ≥ 65/)).toBeVisible({ timeout: 20_000 });
  await expect(card.getByRole("listitem").first()).toContainText("docker");
});

test("đổi bộ lọc 12 tuần + vai trò → gửi lên API, reload vẫn giữ", async ({ page }) => {
  const api = await open(page);
  await waitForCharts(page);
  await page.getByRole("tab", { name: "12 tuần" }).click();
  await page.getByLabel("Vai trò").fill("python");
  const sent = (weeks: string, role: string) =>
    api.requests.some(
      (r) =>
        r.path === "/api/stats/work-mode" &&
        r.params.get("weeks") === weeks &&
        r.params.get("role") === role,
    );
  await expect.poll(() => sent("12", "python")).toBe(true);
  await expect(page).toHaveURL(/weeks=12/);
  await page.reload();
  await expect(page.getByRole("tab", { name: "12 tuần" })).toHaveAttribute(
    "aria-selected",
    "true",
    { timeout: 20_000 },
  );
  await expect(page.getByLabel("Vai trò")).toHaveValue("python");
});

test("xu hướng: mặc định 5 kỹ năng đầu, bỏ chọn một kỹ năng → gọi lại API", async ({ page }) => {
  const api = await open(page);
  await waitForCharts(page);
  const lastTrend = () =>
    api.requests.filter((r) => r.path === "/api/stats/skills/trend").at(-1)?.params.getAll("skills");
  await expect
    .poll(lastTrend)
    .toEqual(["python", "docker", "postgresql", "fastapi", "aws"]);
  const picker = page.getByRole("group", { name: "Chọn kỹ năng cho xu hướng" });
  await picker.getByRole("button", { name: "docker" }).click();
  await expect(picker.getByRole("button", { name: "docker" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect.poll(lastTrend).toEqual(["python", "postgresql", "fastapi", "aws"]);
  // Đủ 5 thì không chọn thêm được → nút kỹ năng chưa chọn bị khoá.
  await picker.getByRole("button", { name: "kubernetes" }).click();
  await expect(picker.getByRole("button", { name: "react" })).toBeDisabled();
});

test("xu hướng: bỏ chọn hết → không còn đường cũ, nhắc chọn kỹ năng", async ({ page }) => {
  await open(page);
  await waitForCharts(page);
  await expect(page.getByRole("img", { name: /Xu hướng/ })).toBeVisible();
  const picker = page.getByRole("group", { name: "Chọn kỹ năng cho xu hướng" });
  for (const skill of ["python", "docker", "postgresql", "fastapi", "aws"]) {
    await picker.getByRole("button", { name: skill }).click();
  }
  await expect(page.getByText("Chọn ít nhất một kỹ năng để xem xu hướng.")).toBeVisible();
  await expect(page.getByRole("img", { name: /Xu hướng/ })).toHaveCount(0);
});

test("lọc vai trò không khớp → Xoá bộ lọc vai trò xoá cả URL lẫn ô nhập", async ({ page }) => {
  await open(page, "empty", "/market?role=xyz");
  await expect(page.getByText("Không có JD nào khớp bộ lọc")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Xoá bộ lọc vai trò" }).click();
  await expect(page).not.toHaveURL(/role=/);
  await expect(page.getByLabel("Vai trò")).toHaveValue("");
  // Bản nháp cũ không được ghi đè lại URL sau debounce.
  await page.waitForTimeout(600);
  await expect(page).not.toHaveURL(/role=/);
  await expect(page.getByText("Chưa đủ dữ liệu thị trường")).toBeVisible();
});

test("mobile 375px, 12 tuần: trục tuần không tràn ngang", async ({ page }) => {
  await open(page, "data", "/market?weeks=12");
  await page.setViewportSize({ width: 375, height: 812 });
  await waitForCharts(page);
  await expect(page.getByRole("img", { name: /Xu hướng/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
});

test("chưa có JD → empty state dẫn về Inbox", async ({ page }) => {
  await open(page, "empty");
  await expect(page.getByText("Chưa đủ dữ liệu thị trường")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Mở Inbox" })).toBeVisible();
});

test("lỗi tải → Thử lại", async ({ page }) => {
  const api = await open(page, "error");
  const retry = page.getByRole("button", { name: "Thử lại" }).first();
  await expect(retry).toBeVisible({ timeout: 15_000 });
  const skillCalls = () => api.requests.filter((r) => r.path === "/api/stats/skills").length;
  const before = skillCalls();
  await retry.click();
  await expect.poll(skillCalls).toBeGreaterThan(before);
});

test("mobile 375px: không tràn ngang", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await waitForCharts(page);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
});

test("market phần dưới (xu hướng + loại công ty) 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  // Trang cuộn trong <main> của shell nên ảnh fullPage không thấy phần dưới → cuộn tới rồi chụp.
  await snap(page, "market-bottom", {
    ready: async (p) => {
      await waitForCharts(p);
      await p.getByRole("region", { name: "Loại công ty" }).scrollIntoViewIfNeeded();
      await p.getByRole("img", { name: /Xu hướng/ }).scrollIntoViewIfNeeded();
    },
  });
});

test("market 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "market", {
    ready: async (p) => {
      await waitForCharts(p);
      await expect(p.getByRole("img", { name: /Xu hướng/ })).toBeVisible();
    },
  });
});
