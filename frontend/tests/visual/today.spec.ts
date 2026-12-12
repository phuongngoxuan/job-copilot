import { expect, test, type Page } from "@playwright/test";

import { mockTodayPage, type TodayMode } from "./fixtures/today";
import { snap } from "./helpers";

// T-028b acceptance: với API mock, trang Hôm nay hiển thị đúng 4 KPI và các danh sách.

async function open(page: Page, mode: TodayMode = "data") {
  const api = await mockTodayPage(page, mode);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  return api;
}

const kpis = (page: Page) => page.getByRole("list", { name: "Chỉ số hôm nay" });
const topJobs = (page: Page) => page.getByRole("region", { name: "Nên xem hôm nay" });
const todos = (page: Page) => page.getByRole("region", { name: "Việc cần làm" });
const skills = (page: Page) => page.getByRole("region", { name: "Kỹ năng thiếu hay gặp" });

async function waitForPage(page: Page): Promise<void> {
  // Lần goto đầu tiên Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(kpis(page).getByRole("link").first()).toBeVisible({ timeout: 20_000 });
  await expect(topJobs(page).getByRole("listitem").first()).toBeVisible();
}

test("lời chào theo ngày giờ VN", async ({ page }) => {
  await open(page);
  await expect(page.getByText("Chào buổi sáng")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Thứ Hai, 14/12")).toBeVisible();
});

test("4 thẻ KPI: đúng số của API, mỗi thẻ mở trang đã lọc", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const cards = kpis(page).getByRole("link");
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0)).toContainText("12");
  await expect(cards.nth(0)).toContainText("JD mới từ hôm qua");
  await expect(cards.nth(1)).toContainText("3");
  await expect(cards.nth(1)).toContainText("rất hợp (≥ 80)");
  await expect(cards.nth(2)).toContainText("2");
  await expect(cards.nth(2)).toContainText("PV sắp tới");
  await expect(cards.nth(3)).toContainText("5/10");
  await expect(cards.nth(3)).toContainText("apply tuần này");
  await expect(cards.nth(0)).toHaveAttribute("href", "/jobs?new=1");
  await expect(cards.nth(1)).toHaveAttribute("href", "/jobs?min_score=80&new=1&sort=-final_score");
  await expect(cards.nth(2)).toHaveAttribute("href", "/tracker");
  await cards.nth(1).click();
  await expect(page).toHaveURL(/\/jobs\?min_score=80&new=1&sort=-final_score$/);
});

test("nên xem hôm nay: JD chưa xử lý theo điểm, kèm kỹ năng còn thiếu", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const rows = topJobs(page).getByRole("listitem");
  // JD 4 đã lưu → không có; còn 4 JD "new" theo thứ tự API trả.
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("Backend Engineer (Python)");
  await expect(rows.first()).toContainText("FinTech Việt");
  await expect(rows.first()).toContainText("25–35 tr");
  // Hồ sơ mẫu có python/nodejs/react → JD 1 thiếu fastapi, postgresql, docker (+1 kafka).
  await expect(rows.first()).toContainText("Thiếu: fastapi, postgresql, docker +1");
  await expect(rows.first().getByRole("link", { name: /Xem/ })).toHaveAttribute("href", "/jobs/1");
});

test("Lưu ở trang Hôm nay → PATCH, JD rời danh sách, thẻ KPI tải lại", async ({ page }) => {
  const api = await open(page);
  await waitForPage(page);
  const before = api.calls();
  const first = topJobs(page).getByRole("listitem").first();
  await first.getByRole("button", { name: "Lưu Backend Engineer (Python)" }).click();
  await expect(page.getByText("Đã lưu", { exact: true })).toBeVisible();
  await expect(topJobs(page).getByText("Backend Engineer (Python)")).toHaveCount(0);
  await expect(topJobs(page).getByRole("listitem")).toHaveCount(3);
  await expect.poll(api.calls).toBeGreaterThan(before);
});

test("việc cần làm: next_date trong 7 ngày, sớm nhất trước", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const items = todos(page).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("PV vòng 2 với CTO");
  await expect(items.nth(0)).toContainText("Fullstack Developer · Công ty ABC");
  await expect(items.nth(0)).toContainText("T6 18/12");
  await expect(items.nth(1)).toContainText("Hỏi lại HR");
  await expect(items.nth(1)).toContainText("CN 20/12");
});

test("kỹ năng thiếu hay gặp: từ /api/stats/learn-next", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  await expect(skills(page)).toContainText("docker");
  await expect(skills(page)).toContainText("55%");
  await expect(skills(page)).toContainText("aws");
});

test("chưa có dữ liệu → empty state có hành động", async ({ page }) => {
  await open(page, "empty");
  await expect(topJobs(page).getByText("Không còn JD mới cần xem")).toBeVisible({
    timeout: 20_000,
  });
  await expect(topJobs(page).getByRole("button", { name: "Thêm JD" })).toBeVisible();
  await expect(todos(page).getByText("Không có việc nào trong 7 ngày tới")).toBeVisible();
  await expect(todos(page).getByRole("link", { name: "Mở Tracker" })).toBeVisible();
  await expect(kpis(page).getByRole("link").nth(3)).toContainText("0/10");
});

test("lỗi tải → Thử lại gọi lại API", async ({ page }) => {
  const api = await open(page, "error");
  const retry = kpis(page).getByRole("button", { name: "Thử lại" });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  const before = api.calls();
  await retry.click();
  await expect.poll(api.calls).toBeGreaterThan(before);
  await expect(topJobs(page).getByRole("button", { name: "Thử lại" })).toBeVisible();
});

test("mobile 375px: không tràn ngang", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await waitForPage(page);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
});

test("today 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "today", { ready: waitForPage });
});

test("today 375 cao: thấy hết các khối dưới màn hình đầu", async ({ page }) => {
  // Shell cuộn trong <main> nên fullPage chỉ chụp 812px đầu; viewport cao để xem được
  // "Việc cần làm" và "Kỹ năng thiếu hay gặp" trên mobile.
  await open(page);
  await page.setViewportSize({ width: 375, height: 2000 });
  await waitForPage(page);
  await expect(skills(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: "test-results/screens/today-mobile-tall-light.png" });
});
