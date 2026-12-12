import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { snap } from "./helpers";

// T-015 acceptance: lọc theo kỹ năng (giữ sau reload), mở panel bằng bàn phím,
// và 4 ảnh Inbox (1280/375 × light/dark) cho ui-reviewer.

async function waitForRows(page: Page): Promise<void> {
  // Bảng (desktop) và thẻ (mobile) cùng nằm trong DOM, một cái bị ẩn bằng CSS → lấy cái đang hiện.
  await expect(
    page.getByText("Backend Engineer (Python)").filter({ visible: true }).first(),
  ).toBeVisible();
}

test("lọc theo kỹ năng, reload vẫn giữ bộ lọc", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs");
  await waitForRows(page);

  await page.getByLabel("Kỹ năng").fill("kafka");
  await page.getByLabel("Kỹ năng").press("Enter");

  await expect(page).toHaveURL(/skill=kafka/);
  const table = page.getByRole("table");
  await expect(table.getByText("Backend Engineer (Python)")).toBeVisible();
  await expect(table.getByText("Senior Node.js Developer")).toHaveCount(0);

  await page.reload();
  await expect(page.getByLabel("Kỹ năng")).toHaveValue("kafka");
  await expect(page.getByRole("table").getByText("Senior Node.js Developer")).toHaveCount(0);
});

test("J/K di chuyển dòng, Enter mở trang chi tiết đầy đủ", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs");
  await waitForRows(page);

  // Chưa chọn dòng nào: J đầu tiên chọn dòng 1, J nữa xuống dòng 2, K quay lại dòng 1.
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.keyboard.press("k");
  await expect(page.locator("tr[aria-current='true']")).toContainText(
    "Backend Engineer (Python)",
  );

  // ui-spec 4.2: click dòng → panel; Enter → chi tiết đầy đủ /jobs/:id (T-017).
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/1$/);
  await expect(page.getByRole("heading", { name: "Backend Engineer (Python)" })).toBeVisible();
});

test("từ Inbox đã lọc mở chi tiết, link ← Inbox quay về đúng bộ lọc", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs?skill=kafka");
  await waitForRows(page);

  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/1$/);
  // Trong <main>: sidebar cũng có link tên "Inbox" (link trơn /jobs).
  await page.getByRole("main").getByRole("link", { name: "Inbox", exact: true }).click();
  await expect(page).toHaveURL(/\/jobs\?skill=kafka$/);
});

test("click dòng mở panel chi tiết, S lưu", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs");
  await waitForRows(page);

  await page.getByRole("table").getByText("Backend Engineer (Python)").click();
  const panel = page.getByRole("dialog");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Backend Engineer (Python)" })).toBeVisible();
  // Chờ hiệu ứng trượt vào xong, nếu không ảnh chụp panel nằm lửng ngoài màn hình.
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.screenshot({ path: "test-results/screens/inbox-panel-desktop-light.png" });
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  const patch = page.waitForRequest(
    (r) => r.method() === "PATCH" && r.url().endsWith("/api/jobs/1"),
  );
  await page.keyboard.press("s");
  expect((await patch).postDataJSON()).toEqual({ status: "saved" });
  // S xong tự sang dòng kế để triage liên tục.
  await expect(page.locator("tr[aria-current='true']")).toContainText("Senior Node.js Developer");
});

test("lọc chưa xử lý: Lưu trong panel thì panel đóng và phím tắt vẫn chạy", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs?new=1");
  await waitForRows(page);

  await page.getByRole("table").getByText("Backend Engineer (Python)").click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: "Lưu" }).click();
  // JD đã lưu rời khỏi danh sách "chưa xử lý" → panel tự đóng.
  await expect(panel).toBeHidden();
  await expect(page.getByRole("table").getByText("Backend Engineer (Python)")).toHaveCount(0);

  // JD vừa lưu đã khuất: X không được âm thầm đổi nó thành "ignored".
  const patches: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "PATCH") patches.push(r.url());
  });
  await page.keyboard.press("x");
  await expect(page.locator("tr[aria-current='true']")).toHaveCount(0);
  // Kiểm "không có request" thì không có sự kiện để chờ → đợi ngắn cho request (nếu có) kịp đi.
  await page.waitForTimeout(500);
  expect(patches).toEqual([]);

  await page.keyboard.press("j");
  await expect(page.locator("tr[aria-current='true']")).toHaveCount(1);
});

test("inbox 1280/375 × light/dark", async ({ page }) => {
  await mockJobsApi(page);
  await page.goto("/jobs");
  await snap(page, "inbox", { ready: waitForRows });
});

test("inbox empty + error", async ({ page }) => {
  await mockJobsApi(page, "empty");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jobs");
  await expect(page.getByText("Inbox đang trống")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/inbox-empty-desktop-light.png" });

  await page.unrouteAll();
  await mockJobsApi(page, "error");
  await page.reload();
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: "test-results/screens/inbox-error-desktop-light.png" });
});
