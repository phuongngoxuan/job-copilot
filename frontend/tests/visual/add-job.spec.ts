import { expect, test, type Page } from "@playwright/test";

import {
  DUPLICATE_MARKER,
  mockJobsApi,
  NEW_JOB_TITLE,
  URL_FETCH_ERROR,
} from "./fixtures/jobs";
import { snap } from "./helpers";

// T-016 acceptance: dán text → JD mới ở đầu Inbox; URL lỗi → gợi ý dán text.
// Thêm: phím N, 409 → mở JD cũ, tiến trình theo bước, 4 ảnh dialog cho ui-reviewer.

const JD_TEXT =
  "Data Engineer (Python, Airflow) — Data Corp, Hà Nội. Lương 30-40 triệu. " +
  "Yêu cầu 2 năm Python, SQL, Airflow.";

async function openInbox(page: Page): Promise<void> {
  await page.goto("/jobs");
  await expect(
    page.getByText("Backend Engineer (Python)").filter({ visible: true }).first(),
  ).toBeVisible();
}

async function openDialogWithN(page: Page) {
  await page.keyboard.press("n");
  const dialog = page.getByRole("dialog", { name: "Thêm JD" });
  await expect(dialog).toBeVisible();
  // Chờ hiệu ứng mở xong để ảnh chụp không bắt dialog đang trượt.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog;
}

test("dán text → JD mới nằm đầu Inbox và panel của nó tự mở", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInbox(page);

  const dialog = await openDialogWithN(page);
  await expect(dialog.getByRole("tab", { name: /Dán text/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await dialog.getByLabel("Nội dung JD").fill(JD_TEXT);
  const post = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/jobs"));
  await dialog.getByRole("button", { name: "Phân tích" }).click();
  expect((await post).postDataJSON()).toEqual({ text: JD_TEXT });

  await expect(dialog).toBeHidden();
  // Chưa có trang /jobs/:id (T-017) → "chuyển tới chi tiết" = panel chi tiết của JD mới.
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("heading", { name: NEW_JOB_TITLE })).toBeVisible();
  await panel.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.screenshot({ path: "test-results/screens/add-job-done-desktop-light.png" });

  // Panel modal làm phần còn lại aria-hidden → đóng panel rồi mới kiểm bảng theo role.
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  const firstRow = page.getByRole("table").locator("tbody tr").first();
  await expect(firstRow).toContainText(NEW_JOB_TITLE);
});

test("URL lỗi → thông báo gợi ý dán text, bấm chuyển sang tab Dán text", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInbox(page);

  await page.getByRole("button", { name: "Thêm JD" }).click();
  const dialog = page.getByRole("dialog", { name: "Thêm JD" });
  await dialog.getByRole("tab", { name: "URL" }).click();

  // Link sai định dạng bị chặn ngay ở client, không gửi request.
  await dialog.getByLabel("Link JD").fill("itviec.com/jd");
  await dialog.getByRole("button", { name: "Phân tích" }).click();
  await expect(dialog.getByText("Link phải bắt đầu bằng http:// hoặc https://")).toBeVisible();

  await dialog.getByLabel("Link JD").fill("https://example.com/jd-can-dang-nhap");
  await dialog.getByRole("button", { name: "Phân tích" }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText(URL_FETCH_ERROR);
  await page.screenshot({ path: "test-results/screens/add-job-url-error-desktop-light.png" });

  await alert.getByRole("button", { name: "Chuyển sang dán text" }).click();
  await expect(dialog.getByRole("tab", { name: /Dán text/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(dialog.getByLabel("Nội dung JD")).toBeFocused();
});

test("JD trùng (409) → báo ngày đã thêm và mở JD cũ", async ({ page }) => {
  await mockJobsApi(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInbox(page);

  const dialog = await openDialogWithN(page);
  await dialog.getByLabel("Nội dung JD").fill(`${JD_TEXT} ${DUPLICATE_MARKER}`);
  await dialog.getByRole("button", { name: "Phân tích" }).click();

  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("JD này đã có");
  await expect(alert).toContainText("2026");
  await alert.getByRole("button", { name: "Mở JD cũ" }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "Backend Engineer (Python)" }),
  ).toBeVisible();
});

test("tiến trình theo bước khi đang phân tích", async ({ page }) => {
  await mockJobsApi(page, "data", { createDelayMs: 2500 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await openInbox(page);

  const dialog = await openDialogWithN(page);
  await dialog.getByLabel("Nội dung JD").fill(JD_TEXT);
  await dialog.getByRole("button", { name: "Phân tích" }).click();
  const progress = dialog.getByRole("status");
  await expect(progress).toContainText("Đang đọc JD");
  await expect(dialog.getByRole("button", { name: /Đang phân tích/ })).toBeDisabled();
  await page.screenshot({ path: "test-results/screens/add-job-progress-desktop-light.png" });
  await expect(dialog).toBeHidden({ timeout: 10_000 });
});

test("dialog Thêm JD 1280/375 × light/dark", async ({ page }) => {
  await mockJobsApi(page);
  await openInbox(page);
  await snap(page, "add-job", {
    fullPage: false,
    ready: async (p) => {
      await expect(
        p.getByText("Backend Engineer (Python)").filter({ visible: true }).first(),
      ).toBeVisible();
      await openDialogWithN(p);
    },
  });
});
