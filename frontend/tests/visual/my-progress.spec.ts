import { expect, test, type Page } from "@playwright/test";

import { formatKpiValue, KPI_META, kpiStatus } from "../../src/lib/kpi";
import { mockKpiApi, SAMPLE_KPIS, type KpiMode } from "./fixtures/kpi";
import { snap } from "./helpers";

// T-028c acceptance: mỗi KPI của design.md mục 16 có số hiển thị hoặc "chưa đủ dữ liệu"/"chưa đo được".

async function open(page: Page, mode: KpiMode = "data") {
  const api = await mockKpiApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/me");
  return api;
}

const list = (page: Page) => page.getByRole("list", { name: "Chỉ số của tôi" });
const card = (page: Page, title: string) =>
  list(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { name: title }) });

async function waitForPage(page: Page): Promise<void> {
  // Lần goto đầu tiên Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(list(page).getByRole("listitem").first()).toBeVisible({ timeout: 20_000 });
}

test("đủ 12 KPI, mỗi KPI có số hoặc lý do", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const items = list(page).getByRole("listitem");
  await expect(items).toHaveCount(SAMPLE_KPIS.items.length);
  // Backend trả U1 → U12 theo thứ tự; so từng thẻ với đúng giá trị và nhãn trạng thái của nó
  // (không dùng /\d/: mã "U1" và dòng "Mục tiêu" đã có chữ số).
  for (const [i, item] of SAMPLE_KPIS.items.entries()) {
    const shown = items.nth(i);
    await expect(shown.getByRole("heading")).toContainText(KPI_META[item.key].title);
    await expect(shown.getByText(kpiStatus(item).label, { exact: true })).toBeVisible();
    const value = formatKpiValue(item);
    if (value === null) {
      expect(["Chưa đủ dữ liệu", "Chưa đo được"]).toContain(kpiStatus(item).label);
    } else {
      await expect(shown).toContainText(value);
    }
  }
});

test("KPI có số: giá trị · mục tiêu · trạng thái · sparkline", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const u5 = card(page, /Dùng đều đặn/);
  await expect(u5).toContainText("4/7 ngày");
  await expect(u5).toContainText("≥ 5/7 ngày");
  await expect(u5).toContainText("Chưa đạt");
  await expect(u5.getByRole("img", { name: /8 tuần/ })).toBeVisible();
  // Nhãn cho trình đọc màn hình: ngày và giá trị phải tách nhau, không đọc thành "16/115/7".
  await expect(u5.getByRole("img")).toHaveAccessibleName(/16\/11: 5\/7 ngày; 23\/11: 6\/7 ngày/);

  const u10 = card(page, /Chi phí AI/);
  await expect(u10).toContainText("3,42 USD");
  await expect(u10).toContainText("≤ 10,00 USD/tháng");
  await expect(u10).toContainText("Đạt");

  const u1 = card(page, /Thời gian lọc JD/);
  await expect(u1).toContainText("1,5 giờ");
  await expect(u1).toContainText("Chưa có mốc so sánh");
});

test("chưa đủ dữ liệu và chưa đo được hiển thị khác nhau", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  const u2 = card(page, /Gợi ý đúng ý/);
  await expect(u2).toContainText("Chưa đủ dữ liệu");
  await expect(u2).toContainText("T-023");
  const u4 = card(page, /Độ chính xác trích xuất/);
  await expect(u4).toContainText("Chưa đo được");
  await expect(u4).toContainText("T-034");
});

test("U6 hiện thêm số apply / 40, U8 ghi mọi level", async ({ page }) => {
  await open(page);
  await waitForPage(page);
  await expect(card(page, /Phễu ứng tuyển/)).toContainText("12/40 apply");
  await expect(card(page, /Phễu ứng tuyển/)).toContainText("25%");
  await expect(card(page, /Biết giá trị thị trường/)).toContainText("mọi level");
});

test("lỗi tải → Thử lại gọi lại API", async ({ page }) => {
  const api = await open(page, "error");
  const retry = page.getByRole("button", { name: "Thử lại" });
  await expect(retry).toBeVisible({ timeout: 20_000 });
  const before = api.calls();
  await retry.click();
  await expect.poll(api.calls).toBeGreaterThan(before);
});

test("mobile 375px: không tràn ngang", async ({ page }) => {
  await open(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await waitForPage(page);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
});

test("me 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "me", { ready: waitForPage });
});

test("me 1280 cao: thấy hết 12 thẻ", async ({ page }) => {
  // Shell cuộn trong <main> nên fullPage chỉ chụp màn hình đầu; viewport cao để xem đủ lưới.
  await open(page);
  await page.setViewportSize({ width: 1280, height: 1800 });
  await waitForPage(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: "test-results/screens/me-desktop-tall-light.png" });
});
