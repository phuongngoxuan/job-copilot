import { expect, test, type Page } from "@playwright/test";

import { mockApplicationsApi, PATCH_ERROR_REFETCH_DELAY_MS } from "./fixtures/applications";
import { mockJobsApi } from "./fixtures/jobs";
import { snap } from "./helpers";

// T-025a acceptance: kéo thẻ đổi cột, reload vẫn đúng; hoàn tác đưa thẻ về cột cũ.

async function open(page: Page, mode: Parameters<typeof mockApplicationsApi>[1] = "data") {
  // Shell (badge Inbox) gọi /api/jobs → mock luôn cho khỏi lỗi console.
  await mockJobsApi(page);
  const api = await mockApplicationsApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/tracker");
  return api;
}

const column = (page: Page, name: string) => page.getByRole("region", { name });
const card = (page: Page, title: string) => page.getByRole("article", { name: new RegExp(title) });

async function waitForBoard(page: Page): Promise<void> {
  // Lần goto đầu tiên Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(card(page, "Backend Engineer")).toBeVisible({ timeout: 20_000 });
}

// Kéo thả HTML5 hỏng nếu bảng cuộn ngang giữa lúc kéo, nên chỉ kéo giữa các cột đã nằm
// trong viewport 1280px (4 cột đầu).

test("kéo thẻ sang cột khác → PATCH status, reload vẫn ở cột mới", async ({ page }) => {
  const api = await open(page);
  await waitForBoard(page);

  await card(page, "Backend Engineer").dragTo(column(page, "Đã apply"));
  await expect(
    column(page, "Đã apply").getByRole("article", { name: /Backend Engineer/ }),
  ).toBeVisible();
  await expect.poll(() => api.patches).toEqual([{ id: 1, status: "applied" }]);

  await page.reload();
  await waitForBoard(page);
  await expect(
    column(page, "Đã apply").getByRole("article", { name: /Backend Engineer/ }),
  ).toBeVisible();
  await expect(
    column(page, "Đã lưu").getByRole("article", { name: /Backend Engineer/ }),
  ).toHaveCount(0);
});

test("Hoàn tác trong toast → thẻ về cột cũ, applied_at tự điền bị trả về null", async ({
  page,
}) => {
  const api = await open(page);
  await waitForBoard(page);

  await card(page, "Backend Engineer").dragTo(column(page, "Đã apply"));
  await expect(
    column(page, "Đã apply").getByRole("article", { name: /Backend Engineer/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hoàn tác" }).click();

  await expect(
    column(page, "Đã lưu").getByRole("article", { name: /Backend Engineer/ }),
  ).toBeVisible();
  // Backend tự điền applied_at khi vào "applied"; hoàn tác phải gửi kèm giá trị cũ (null),
  // nếu không DB giữ ngày apply cho một JD chưa hề apply.
  await expect
    .poll(() => api.patches)
    .toEqual([
      { id: 1, status: "applied" },
      { id: 1, status: "saved", applied_at: null },
    ]);
});

test("PATCH lỗi → thẻ quay về cột cũ, toast lỗi ở lại", async ({ page }) => {
  await open(page, "patch-error");
  await waitForBoard(page);

  await card(page, "Backend Engineer").dragTo(column(page, "Đã apply"));
  await expect(page.getByText("Không đổi được trạng thái")).toBeVisible();
  // Timeout ngắn hơn độ trễ GET của fixture: chỉ pass nếu chính client trả thẻ về.
  const beforeRefetch = { timeout: PATCH_ERROR_REFETCH_DELAY_MS / 2 };
  await expect(
    column(page, "Đã lưu").getByRole("article", { name: /Backend Engineer/ }),
  ).toBeVisible(beforeRefetch);
  await expect(
    column(page, "Đã apply").getByRole("article", { name: /Backend Engineer/ }),
  ).toHaveCount(0, beforeRefetch);
});

test("đổi trạng thái không cần kéo (bàn phím / mobile)", async ({ page }) => {
  const api = await open(page);
  await waitForBoard(page);

  await card(page, "AI Engineer")
    .getByRole("combobox", { name: /Chuyển trạng thái/ })
    .click();
  await page.getByRole("option", { name: "Sàng lọc" }).click();
  await expect(
    column(page, "Sàng lọc").getByRole("article", { name: /AI Engineer/ }),
  ).toBeVisible();
  await expect.poll(() => api.patches).toEqual([{ id: 2, status: "screening" }]);
});

test("thẻ quá 14 ngày không cập nhật → cảnh báo đỏ; bước tiếp theo hiển thị", async ({ page }) => {
  await open(page);
  await waitForBoard(page);
  const stale = card(page, "Senior Node.js");
  await expect(stale.getByText(/20 ngày/)).toHaveClass(/text-destructive/);
  await expect(stale.getByText("Hỏi lại HR")).toBeVisible();
  await expect(card(page, "Backend Engineer").getByText(/2 ngày/)).not.toHaveClass(
    /text-destructive/,
  );
});

test("chưa có đơn → empty state dẫn về Inbox", async ({ page }) => {
  await open(page, "empty");
  await expect(page.getByText("Chưa có đơn ứng tuyển nào")).toBeVisible();
  await expect(page.getByRole("link", { name: "Mở Inbox" })).toBeVisible();
});

test("lỗi tải → Thử lại", async ({ page }) => {
  await open(page, "error");
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible({ timeout: 15_000 });
});

// T-025b acceptance: toggle Kanban/Bảng giữ sau reload; phễu hiện đúng số của API mock.

test("toggle sang Bảng → reload vẫn là Bảng; đổi trạng thái được ngay trong bảng", async ({
  page,
}) => {
  const api = await open(page);
  await waitForBoard(page);

  await page.getByRole("tab", { name: "Bảng" }).click();
  const table = page.getByRole("table", { name: "Danh sách đơn ứng tuyển" });
  await expect(table.getByRole("row", { name: /Backend Engineer/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Đã apply" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("tab", { name: "Bảng" })).toHaveAttribute("aria-selected", "true", {
    timeout: 20_000,
  });
  await expect(table.getByRole("row", { name: /Senior Node.js/ })).toBeVisible();

  await table
    .getByRole("row", { name: /AI Engineer/ })
    .getByRole("combobox", { name: /Chuyển trạng thái/ })
    .click();
  await page.getByRole("option", { name: "Sàng lọc" }).click();
  await expect.poll(() => api.patches).toEqual([{ id: 2, status: "screening" }]);

  await page.getByRole("tab", { name: "Kanban" }).click();
  await page.reload();
  await waitForBoard(page);
  await expect(page.getByRole("tab", { name: "Kanban" })).toHaveAttribute("aria-selected", "true");
});

test("bảng: thẻ quá 14 ngày có cảnh báo đỏ", async ({ page }) => {
  await open(page);
  await waitForBoard(page);
  await page.getByRole("tab", { name: "Bảng" }).click();
  const row = page.getByRole("row", { name: /Senior Node.js/ });
  await expect(row.getByText(/20 ngày/)).toHaveClass(/text-destructive/);
  // Ngày apply là kiểu date "YYYY-MM-DD" → hiện dd/mm/yyyy, không lệch múi giờ.
  await expect(row.getByText("20/11/2026")).toBeVisible();
});

test("phễu mini hiện đúng số và tỉ lệ chuyển đổi của API", async ({ page }) => {
  await open(page);
  const funnel = page.getByRole("list", { name: "Phễu ứng tuyển" });
  await expect(funnel.getByRole("listitem")).toHaveCount(5, { timeout: 20_000 });
  const stage = (label: string) => funnel.getByRole("listitem").filter({ hasText: label });
  // Số "reached" là span chữ lớn; so nguyên văn để "6" không khớp nhầm vào "67%".
  const reached = (label: string) => stage(label).locator("span.text-xl");
  const expected: [string, string, string | null][] = [
    ["Đã lưu", "12", null],
    ["Đã apply", "9", "75%"],
    ["Sàng lọc", "6", "67%"],
    ["Phỏng vấn", "3", "50%"],
    ["Offer", "0", "0%"],
  ];
  for (const [label, count, rate] of expected) {
    await expect(reached(label)).toHaveText(count);
    if (rate) await expect(stage(label)).toContainText(rate);
    // Bước đầu không có bước trước → không có tỉ lệ.
    else await expect(stage(label)).not.toContainText("%");
  }
});

test("phễu lỗi → chỉ phễu báo lỗi + Thử lại, bảng vẫn dùng được", async ({ page }) => {
  await open(page, "funnel-error");
  await waitForBoard(page);
  await expect(page.getByText("Không tải được phễu ứng tuyển.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
  await expect(card(page, "Senior Node.js")).toBeVisible();
});

test("mobile 375px: phễu cuộn ngang trong chỗ của nó, cả trang không bị tràn ngang", async ({
  page,
}) => {
  await open(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole("list", { name: "Phễu ứng tuyển" })).toBeVisible({
    timeout: 20_000,
  });
  for (const tab of ["Kanban", "Bảng"]) {
    await page.getByRole("tab", { name: tab }).click();
    if (tab === "Bảng") {
      // < 768px bảng thành danh sách thẻ (ui-spec 3), vẫn đổi trạng thái được trên từng thẻ.
      const list = page.getByRole("list", { name: "Danh sách đơn ứng tuyển" });
      await expect(
        list.getByRole("listitem", { name: /Senior Node.js/ }).getByText(/20 ngày/),
      ).toHaveClass(/text-destructive/);
      await expect(page.getByRole("table")).toBeHidden();
    }
    // Danh sách dài hơn màn hình không được ép phễu dẹt lại (trang là flex cột).
    const box = await page.getByRole("list", { name: "Phễu ứng tuyển" }).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThan(60);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(375);
  }
});

test("tracker 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "tracker", { ready: waitForBoard });
});

test("tracker dạng bảng 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await waitForBoard(page);
  await page.getByRole("tab", { name: "Bảng" }).click();
  await snap(page, "tracker-table", {
    // Desktop là dòng bảng, mobile là thẻ trong danh sách → chờ chữ, không chờ role.
    ready: (p) =>
      expect(p.getByText("Backend Engineer (Python)").filter({ visible: true })).toBeVisible({
        timeout: 20_000,
      }),
  });
});
