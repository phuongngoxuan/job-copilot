import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { mockProfileApi } from "./fixtures/profile";
import { mockSalaryApi, type SalaryMode } from "./fixtures/salary";
import { snap } from "./helpers";

// T-027b acceptance: trang Lương hiển thị đúng P25/P50/P75 và n của API mock,
// low_confidence → cảnh báo "ít dữ liệu".

async function open(
  page: Page,
  mode: SalaryMode = "data",
  path = "/salary",
  profile: "data" | "empty" = "data",
) {
  // Shell (badge Inbox) gọi /api/jobs → mock luôn cho khỏi lỗi console.
  await mockJobsApi(page);
  await mockProfileApi(page, profile);
  const api = await mockSalaryApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(path);
  return api;
}

const levelChart = (page: Page) => page.getByRole("list", { name: "Lương theo level" });
const rateCard = (page: Page) => page.getByRole("region", { name: "Giá thị trường của bạn" });

async function waitForChart(page: Page): Promise<void> {
  // Lần goto đầu tiên Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(levelChart(page).getByRole("listitem").first()).toBeVisible({ timeout: 20_000 });
}

test("lương theo level: đúng P25/P50/P75 và n, theo thứ tự API", async ({ page }) => {
  await open(page);
  await waitForChart(page);
  const rows = levelChart(page).getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText("Tất cả level");
  await expect(rows.first()).toContainText("48 JD");
  const middle = rows.filter({ hasText: "Middle" });
  await expect(middle).toContainText("P25 22 tr");
  await expect(middle).toContainText("P50 28 tr");
  await expect(middle).toContainText("P75 35 tr");
  await expect(middle).toContainText("20 JD");
  await expect(middle).not.toContainText("Ít dữ liệu");
  await expect(rows.last()).toContainText("Không rõ level");
});

test("level có n < 15 → nhãn Ít dữ liệu", async ({ page }) => {
  await open(page);
  await waitForChart(page);
  const senior = levelChart(page).getByRole("listitem").filter({ hasText: "Senior" });
  await expect(senior).toContainText("9 JD");
  await expect(senior).toContainText("Ít dữ liệu");
});

test("giá của bạn: mặc định Middle, khoảng P25–P75, n, so với lương mong muốn", async ({ page }) => {
  const api = await open(page);
  const card = rateCard(page);
  await expect(card.getByText("24–36 tr")).toBeVisible({ timeout: 20_000 });
  await expect(card).toContainText("P50 30 tr");
  await expect(card).toContainText("18 JD");
  await expect(card).toContainText("35 tr");
  await expect(card).toContainText("nằm trong khoảng thị trường");
  await expect(card.getByRole("status")).toHaveCount(0);
  // Luôn gửi level, kể cả lần đầu.
  const rateCalls = api.requests.filter((r) => r.path === "/api/stats/my-market-rate");
  expect(rateCalls.every((r) => r.params.get("level") === "middle")).toBe(true);
});

test("giá của bạn: đổi sang Senior → gửi level, ít dữ liệu → cảnh báo, giữ qua reload", async ({
  page,
}) => {
  const api = await open(page);
  const card = rateCard(page);
  await expect(card.getByText("24–36 tr")).toBeVisible({ timeout: 20_000 });
  await card.getByRole("combobox", { name: "Level của bạn" }).click();
  await page.getByRole("option", { name: "Senior" }).click();
  await expect(card.getByText("38–52 tr")).toBeVisible();
  await expect(card.getByRole("status")).toContainText("Ít dữ liệu");
  await expect(card.getByRole("status")).toContainText("6 JD");
  await expect(card).toContainText("thấp hơn P25");
  expect(
    api.requests.some(
      (r) => r.path === "/api/stats/my-market-rate" && r.params.get("level") === "senior",
    ),
  ).toBe(true);
  await expect(page).toHaveURL(/level=senior/);
  await page.reload();
  await expect(rateCard(page).getByText("38–52 tr")).toBeVisible({ timeout: 20_000 });
});

test("giá của bạn: level không có JD khớp → nói rõ, không hiện số", async ({ page }) => {
  await open(page, "data", "/salary?level=lead");
  const card = rateCard(page);
  await expect(card.getByText(/Chưa có JD Lead nào có lương/)).toBeVisible({ timeout: 20_000 });
});

test("giá của bạn: hồ sơ chưa có kỹ năng → dẫn tới Cài đặt", async ({ page }) => {
  await open(page, "no-skills", "/salary", "empty");
  const card = rateCard(page);
  await expect(card.getByRole("link", { name: "Thêm kỹ năng" })).toBeVisible({ timeout: 20_000 });
});

test("lọc kỹ năng → gửi skill lên API, không khớp → Xoá bộ lọc", async ({ page }) => {
  const api = await open(page);
  await waitForChart(page);
  await page.getByLabel("Kỹ năng").fill("python");
  await expect
    .poll(() =>
      api.requests.some(
        (r) => r.path === "/api/stats/salary" && r.params.get("skill") === "python",
      ),
    )
    .toBe(true);
  await expect(page).toHaveURL(/skill=python/);
  await page.getByLabel("Kỹ năng").fill("cobol");
  await expect(page.getByText("Không có JD có lương nào yêu cầu “cobol”")).toBeVisible();
  await page.getByRole("button", { name: "Xoá bộ lọc kỹ năng" }).click();
  await expect(page).not.toHaveURL(/skill=/);
  await expect(page.getByLabel("Kỹ năng")).toHaveValue("");
  await waitForChart(page);
});

test("chưa có JD có lương → empty state dẫn về Inbox", async ({ page }) => {
  await open(page, "empty");
  await expect(page.getByText("Chưa đủ dữ liệu lương")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Mở Inbox" })).toBeVisible();
});

test("lỗi tải → Thử lại", async ({ page }) => {
  const api = await open(page, "error");
  const retry = page.getByRole("button", { name: "Thử lại" }).first();
  await expect(retry).toBeVisible({ timeout: 15_000 });
  const calls = () => api.requests.filter((r) => r.path === "/api/stats/salary").length;
  const before = calls();
  await retry.click();
  await expect.poll(calls).toBeGreaterThan(before);
});

test("mobile 375px: không tràn ngang", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await waitForChart(page);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
});

test("salary phần dưới (trục + chú giải) 1280/375 × light/dark", async ({ page }) => {
  await open(page, "data", "/salary?level=senior");
  // Trang cuộn trong <main> của shell nên ảnh fullPage không thấy phần dưới → cuộn tới rồi chụp.
  await snap(page, "salary-bottom", {
    ready: async (p) => {
      await waitForChart(p);
      await p.getByText("P50 (trung vị)").scrollIntoViewIfNeeded();
    },
  });
});

test("salary 1280/375 × light/dark", async ({ page }) => {
  await open(page, "data", "/salary?level=senior");
  await snap(page, "salary", {
    ready: async (p) => {
      await waitForChart(p);
      await expect(rateCard(p).getByText("38–52 tr")).toBeVisible();
    },
  });
});
