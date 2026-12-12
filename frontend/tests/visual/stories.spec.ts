import { expect, test, type Page } from "@playwright/test";

import { mockJobsApi } from "./fixtures/jobs";
import { mockStoriesApi, type StoriesMode } from "./fixtures/stories";
import { snap } from "./helpers";

// T-030b: lưới story, editor STAR (tạo/sửa/xoá), "Đánh giá story" chỉ hiện gợi ý; 4 ảnh.

async function open(page: Page, mode: StoriesMode = "data"): Promise<void> {
  // Shell (badge Inbox) gọi /api/jobs → mock luôn cho khỏi lỗi console.
  await mockJobsApi(page);
  await mockStoriesApi(page, mode);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/stories");
}

const grid = (page: Page) => page.getByRole("list", { name: "Câu chuyện" });

async function waitForGrid(page: Page): Promise<void> {
  // Lần goto đầu Vite phải compile trang trên máy yếu → cho dư thời gian.
  await expect(grid(page).getByRole("listitem")).toHaveCount(3, { timeout: 20_000 });
}

async function openStory(page: Page, title: RegExp) {
  await grid(page).getByRole("button", { name: title }).click();
  const editor = page.getByRole("dialog", { name: "Sửa câu chuyện" });
  await expect(editor).toBeVisible();
  // Chờ hiệu ứng trượt vào xong, không thì ảnh chụp Sheet nằm giữa chừng.
  await editor.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return editor;
}

test("lưới hiện dự án, tiêu đề, tóm tắt, tag", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  const first = grid(page).getByRole("listitem").first();
  await expect(first).toContainText("Job Copilot");
  await expect(first).toContainText("p95 giảm từ 1,2s xuống 450ms");
  await expect(first).toContainText("performance");
  await expect(grid(page).getByText("Chưa viết nội dung STAR")).toBeVisible();
});

test("tạo story mới: POST đủ trường, xong đánh giá được ngay", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  await page.getByRole("button", { name: "Viết câu chuyện" }).click();
  const editor = page.getByRole("dialog", { name: "Câu chuyện mới" });
  await expect(editor.getByRole("button", { name: "Đánh giá story" })).toBeDisabled();

  await editor.getByLabel("Dự án").fill("Job Copilot");
  await editor.getByLabel("Tiêu đề").fill("Tự động hoá deploy");
  await editor.getByLabel("Action").fill("Tôi viết pipeline CI");
  await editor.getByRole("textbox", { name: "Tags" }).fill("DevOps");

  const post = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/stories"));
  await editor.getByRole("button", { name: "Lưu" }).click();
  const body = (await post).postDataJSON() as Record<string, unknown>;
  expect(body).toMatchObject({ title: "Tự động hoá deploy", task: null, tags: ["DevOps"] });

  await expect(page.getByText("Đã lưu câu chuyện")).toBeVisible();
  const saved = page.getByRole("dialog", { name: "Sửa câu chuyện" });
  await expect(saved.getByRole("button", { name: "Đánh giá story" })).toBeEnabled();
  // Lưới bị aria-hidden khi Sheet mở (Radix) → đóng rồi mới đếm.
  await page.keyboard.press("Escape");
  await expect(grid(page).getByRole("listitem")).toHaveCount(4);
});

test("thiếu tiêu đề → lỗi dưới ô, không gửi request", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  let writes = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/stories") && r.method() !== "GET") writes += 1;
  });
  await page.getByRole("button", { name: "Viết câu chuyện" }).click();
  const editor = page.getByRole("dialog", { name: "Câu chuyện mới" });
  await editor.getByLabel("Dự án").fill("X");
  await editor.getByRole("button", { name: "Lưu" }).click();
  await expect(editor.getByLabel("Tiêu đề")).toHaveAttribute("aria-invalid", "true");
  await expect(editor.getByLabel("Tiêu đề")).toBeFocused();
  expect(writes).toBe(0);
});

test("sửa story: PUT ghi đè; có thay đổi chưa lưu thì chưa đánh giá được", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  const editor = await openStory(page, /Hướng dẫn 2 bạn junior/);
  await editor.getByLabel("Result").fill("2 bạn tự làm được task sau 3 tuần.");
  await expect(editor.getByRole("button", { name: "Đánh giá story" })).toBeDisabled();
  await expect(editor.getByText(/Có thay đổi chưa lưu/)).toBeVisible();

  const put = page.waitForRequest((r) => r.method() === "PUT" && r.url().endsWith("/api/stories/2"));
  await editor.getByRole("button", { name: "Lưu" }).click();
  const body = (await put).postDataJSON() as Record<string, unknown>;
  expect(body.result).toBe("2 bạn tự làm được task sau 3 tuần.");
  expect(body.tech).toEqual(["react", "typescript", "tanstack-query"]);
  await expect(editor.getByRole("button", { name: "Đánh giá story" })).toBeEnabled();
});

test("đánh giá story: hiện vấn đề + gợi ý, không đổi nội dung", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  const editor = await openStory(page, /Hướng dẫn 2 bạn junior/);
  const action = editor.getByLabel("Action");
  const before = await action.inputValue();
  let writes = 0;
  page.on("request", (r) => {
    if (["PUT", "DELETE"].includes(r.method())) writes += 1;
  });
  await editor.getByRole("button", { name: "Đánh giá story" }).click();
  await expect(editor.getByRole("list", { name: "Vấn đề" })).toContainText("Chưa rõ bạn tự làm gì");
  await expect(editor.getByRole("list", { name: "Gợi ý" }).getByRole("listitem")).toHaveCount(2);
  await expect(editor.getByText("Độ dài khi đánh giá: 32/350 từ.")).toBeVisible();
  await expect(action).toHaveValue(before);
  expect(writes).toBe(0);
  await editor.getByText("Độ dài khi đánh giá").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "test-results/screens/stories-review-desktop-light.png" });

  // Sửa nội dung → kết quả cũ biến mất, không bị hiểu là nhận xét về bản mới.
  await action.fill("Tôi tổ chức buổi pair programming hằng tuần.");
  await expect(editor.getByRole("list", { name: "Vấn đề" })).toBeHidden();
});

test("AI lỗi (503) → hiện thông báo của server", async ({ page }) => {
  await open(page, "review-error");
  await waitForGrid(page);
  const editor = await openStory(page, /Giảm p95/);
  await editor.getByRole("button", { name: "Đánh giá story" }).click();
  await expect(editor.getByRole("alert")).toContainText("Không đánh giá được story lúc này");
});

test("xoá story: hỏi xác nhận, xong biến khỏi lưới", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  const editor = await openStory(page, /Thuyết phục khách hàng/);
  await editor.getByRole("button", { name: "Xoá", exact: true }).click();
  await page.getByRole("button", { name: "Xoá vĩnh viễn" }).click();
  await expect(page.getByText("Đã xoá câu chuyện")).toBeVisible();
  await expect(grid(page).getByRole("listitem")).toHaveCount(2);
});

test("đóng khi có thay đổi chưa lưu → hỏi trước khi bỏ", async ({ page }) => {
  await open(page);
  await waitForGrid(page);
  const editor = await openStory(page, /Giảm p95/);
  await editor.getByLabel("Task").fill("Đổi khác");
  const confirm = page.getByRole("dialog", { name: "Bỏ các thay đổi chưa lưu?" });

  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Huỷ" }).click();
  await expect(confirm).toBeHidden();
  await expect(editor.getByLabel("Task")).toHaveValue("Đổi khác");

  await editor.getByRole("button", { name: "Đóng", exact: true }).first().click();
  await confirm.getByRole("button", { name: "Bỏ thay đổi" }).click();
  await expect(editor).toBeHidden();
});

test("chưa có story → empty state mở editor", async ({ page }) => {
  await open(page, "empty");
  await expect(page.getByText("Chưa có câu chuyện nào")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: "test-results/screens/stories-empty-desktop-light.png" });
  await page.getByRole("button", { name: "Viết câu chuyện" }).click();
  await expect(page.getByRole("dialog", { name: "Câu chuyện mới" })).toBeVisible();
});

test("lỗi tải → Thử lại", async ({ page }) => {
  await open(page, "error");
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible({ timeout: 20_000 });
});

test("stories 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "stories", { ready: waitForGrid });
});

test("editor 1280/375 × light/dark", async ({ page }) => {
  await open(page);
  await snap(page, "stories-editor", {
    fullPage: false,
    ready: async (p) => {
      await waitForGrid(p);
      await openStory(p, /Giảm p95/);
    },
  });
});
