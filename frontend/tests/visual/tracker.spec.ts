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

test("tracker 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "tracker", { ready: waitForBoard });
});
